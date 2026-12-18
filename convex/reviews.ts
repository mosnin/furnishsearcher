import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { getCurrentUser, publicUser, requireUser } from "./lib/auth";
import { notify } from "./lib/notify";
import { rateLimit } from "./lib/rateLimit";
import {
  HOUR_MS,
  bookingLink,
  cleanText,
  listingCard,
  recomputeListingRating,
  reviewVisible,
  validateRating,
} from "./lib/bookingRules";

/**
 * Two-way, blind-reveal reviews (ADR-004).
 * - Guest reviews the listing (reviews table) once per completed booking.
 * - Host reviews the guest (guestReviews) once per completed booking.
 * - Both stay unpublished until the other side submits or the 14-day window
 *   closes (bookings.publishExpiredReviewWindows -> publishForBooking).
 * Legacy reviews without bookingId stay readable; new ones require a booking.
 */

const MAX_COMMENT = 2000;
const MAX_RESPONSE = 1000;

async function eligibleBooking(ctx: MutationCtx, bookingId: Id<"bookings">, user: Doc<"users">, role: "guest" | "host") {
  const b = await ctx.db.get(bookingId);
  if (!b) throw new Error("Booking not found");
  if ((role === "guest" ? b.guestId : b.hostId) !== user._id) throw new Error("Booking not found");
  if (b.status !== "completed") throw new Error("You can review only after a completed stay.");
  if (!b.reviewWindowEndsAt || b.reviewWindowEndsAt <= Date.now()) throw new Error("The review window for this stay has closed.");
  return b;
}

/** Publish both sides of a booking's reviews and refresh the listing rating. Idempotent. */
async function publishBoth(ctx: MutationCtx, booking: Doc<"bookings">) {
  let changed = false;
  const reviews = await ctx.db
    .query("reviews")
    .withIndex("by_booking", (q) => q.eq("bookingId", booking._id))
    .take(5);
  for (const r of reviews) {
    if (r.published !== true) {
      await ctx.db.patch(r._id, { published: true });
      changed = true;
    }
  }
  const guestReviews = await ctx.db
    .query("guestReviews")
    .withIndex("by_booking", (q) => q.eq("bookingId", booking._id))
    .take(5);
  for (const g of guestReviews) {
    if (!g.published) {
      await ctx.db.patch(g._id, { published: true });
      changed = true;
    }
  }
  if (changed) {
    await recomputeListingRating(ctx, booking.listingId);
    for (const to of [booking.guestId, booking.hostId]) {
      await notify(ctx, to, {
        type: "reviews_published",
        title: "Reviews for your stay are now visible",
        link: bookingLink(booking._id),
      });
    }
  }
  return changed;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

/** Guest reviews the listing for a completed booking. */
export const create = mutation({
  args: {
    bookingId: v.id("bookings"),
    rating: v.number(),
    comment: v.string(),
    cleanliness: v.optional(v.number()),
    accuracy: v.optional(v.number()),
    communication: v.optional(v.number()),
    location: v.optional(v.number()),
    value: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const rating = validateRating(args.rating, "Rating")!;
    const comment = cleanText(args.comment, "Review", MAX_COMMENT);
    const cats = {
      cleanliness: validateRating(args.cleanliness, "Cleanliness"),
      accuracy: validateRating(args.accuracy, "Accuracy"),
      communication: validateRating(args.communication, "Communication"),
      location: validateRating(args.location, "Location"),
      value: validateRating(args.value, "Value"),
    };
    await rateLimit(ctx, `review:${user._id}`, 10, HOUR_MS);
    const b = await eligibleBooking(ctx, args.bookingId, user, "guest");
    const dup = await ctx.db
      .query("reviews")
      .withIndex("by_booking", (q) => q.eq("bookingId", b._id))
      .first();
    if (dup || b.guestReviewed) throw new Error("You already reviewed this stay.");
    const id = await ctx.db.insert("reviews", {
      listingId: b.listingId,
      landlordId: b.hostId,
      reviewerId: user._id,
      rating,
      comment,
      createdAt: Date.now(),
      bookingId: b._id,
      ...cats,
      published: false,
    });
    await ctx.db.patch(b._id, { guestReviewed: true, updatedAt: Date.now() });
    if (b.hostReviewed) {
      await publishBoth(ctx, b);
    } else {
      await notify(ctx, b.hostId, {
        type: "review_received",
        title: "Your guest left a review",
        body: "Write yours to reveal both reviews.",
        link: bookingLink(b._id),
      });
    }
    return id;
  },
});

/** Host reviews the guest for a completed booking. */
export const reviewGuest = mutation({
  args: {
    bookingId: v.id("bookings"),
    rating: v.number(),
    comment: v.string(),
    wouldHostAgain: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const rating = validateRating(args.rating, "Rating")!;
    const comment = cleanText(args.comment, "Review", MAX_COMMENT);
    await rateLimit(ctx, `review:${user._id}`, 10, HOUR_MS);
    const b = await eligibleBooking(ctx, args.bookingId, user, "host");
    const dup = await ctx.db
      .query("guestReviews")
      .withIndex("by_booking", (q) => q.eq("bookingId", b._id))
      .first();
    if (dup || b.hostReviewed) throw new Error("You already reviewed this guest.");
    const id = await ctx.db.insert("guestReviews", {
      bookingId: b._id,
      hostId: user._id,
      guestId: b.guestId,
      rating,
      comment,
      wouldHostAgain: args.wouldHostAgain,
      published: false,
      createdAt: Date.now(),
    });
    await ctx.db.patch(b._id, { hostReviewed: true, updatedAt: Date.now() });
    if (b.guestReviewed) {
      await publishBoth(ctx, b);
    } else {
      await notify(ctx, b.guestId, {
        type: "review_received",
        title: "Your host left a review",
        body: "Write yours to reveal both reviews.",
        link: bookingLink(b._id),
      });
    }
    return id;
  },
});

/** Host responds publicly to a published review of their listing, once. */
export const hostRespond = mutation({
  args: { reviewId: v.id("reviews"), text: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const text = cleanText(args.text, "Response", MAX_RESPONSE);
    const review = await ctx.db.get(args.reviewId);
    if (!review || review.landlordId !== user._id) throw new Error("Review not found");
    if (!reviewVisible(review)) throw new Error("You can respond once the review is published.");
    if (review.hostResponse) throw new Error("You already responded to this review.");
    await ctx.db.patch(review._id, { hostResponse: text, hostResponseAt: Date.now() });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

async function projectReview(ctx: QueryCtx, r: Doc<"reviews">) {
  const reviewer = await ctx.db.get(r.reviewerId);
  return {
    _id: r._id,
    listingId: r.listingId,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    verifiedStay: !!r.bookingId,
    cleanliness: r.cleanliness,
    accuracy: r.accuracy,
    communication: r.communication,
    location: r.location,
    value: r.value,
    hostResponse: r.hostResponse,
    hostResponseAt: r.hostResponseAt,
    reviewer: publicUser(reviewer),
  };
}

/** Published reviews for a listing, newest first. */
export const byListing = query({
  args: { listingId: v.id("listings"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query("reviews")
      .withIndex("by_listing", (q) => q.eq("listingId", args.listingId))
      .order("desc")
      .filter((q) => q.and(q.neq(q.field("published"), false), q.neq(q.field("hidden"), true)))
      .paginate(args.paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((r) => projectReview(ctx, r))) };
  },
});

/** Published reviews across a host's listings, newest first. */
export const byHost = query({
  args: { hostId: v.id("users"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query("reviews")
      .withIndex("by_landlord", (q) => q.eq("landlordId", args.hostId))
      .order("desc")
      .filter((q) => q.and(q.neq(q.field("published"), false), q.neq(q.field("hidden"), true)))
      .paginate(args.paginationOpts);
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (r) => ({ ...(await projectReview(ctx, r)), listing: listingCard(await ctx.db.get(r.listingId)) }))
      ),
    };
  },
});

/** Host rating summary over the latest 500 published reviews. */
export const getAverageRating = query({
  args: { landlordId: v.id("users") },
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("reviews")
      .withIndex("by_landlord", (q) => q.eq("landlordId", args.landlordId))
      .order("desc")
      .take(500);
    const visible = rows.filter(reviewVisible);
    if (!visible.length) return { average: 0, count: 0 };
    const average = Math.round((visible.reduce((s, r) => s + r.rating, 0) / visible.length) * 10) / 10;
    return { average, count: visible.length };
  },
});

/**
 * Published host-written reviews of a guest. Visible to the guest, admins,
 * and hosts who have received a booking request from that guest.
 */
export const guestReputation = query({
  args: { guestId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    let allowed = user._id === args.guestId || user.role === "admin";
    if (!allowed) {
      const theirs = await ctx.db
        .query("bookings")
        .withIndex("by_guest", (q) => q.eq("guestId", args.guestId))
        .order("desc")
        .take(200);
      allowed = theirs.some((b) => b.hostId === user._id);
    }
    if (!allowed) return null;
    const rows = (
      await ctx.db
        .query("guestReviews")
        .withIndex("by_guest", (q) => q.eq("guestId", args.guestId))
        .order("desc")
        .take(200)
    ).filter((g) => g.published);
    const count = rows.length;
    const average = count ? Math.round((rows.reduce((s, g) => s + g.rating, 0) / count) * 10) / 10 : 0;
    const answered = rows.filter((g) => g.wouldHostAgain !== undefined);
    const wouldHostAgainRate = answered.length ? answered.filter((g) => g.wouldHostAgain).length / answered.length : null;
    const recent = await Promise.all(
      rows.slice(0, 10).map(async (g) => ({
        _id: g._id,
        rating: g.rating,
        comment: g.comment,
        wouldHostAgain: g.wouldHostAgain,
        createdAt: g.createdAt,
        host: publicUser(await ctx.db.get(g.hostId)),
      }))
    );
    return { count, average, wouldHostAgainRate, recent };
  },
});

/** Completed stays in their review window that the caller has not reviewed yet. */
export const pendingReviews = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const now = Date.now();
    const [asGuest, asHost] = await Promise.all([
      ctx.db
        .query("bookings")
        .withIndex("by_guest_status", (q) => q.eq("guestId", user._id).eq("status", "completed"))
        .order("desc")
        .take(50),
      ctx.db
        .query("bookings")
        .withIndex("by_host_status", (q) => q.eq("hostId", user._id).eq("status", "completed"))
        .order("desc")
        .take(50),
    ]);
    const open = (b: Doc<"bookings">) => !!b.reviewWindowEndsAt && b.reviewWindowEndsAt > now;
    const items = [
      ...asGuest.filter((b) => open(b) && !b.guestReviewed).map((b) => ({ b, role: "guest" as const })),
      ...asHost.filter((b) => open(b) && !b.hostReviewed).map((b) => ({ b, role: "host" as const })),
    ];
    return await Promise.all(
      items.map(async ({ b, role }) => ({
        bookingId: b._id,
        role,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        reviewWindowEndsAt: b.reviewWindowEndsAt!,
        listing: listingCard(await ctx.db.get(b.listingId)),
        otherUser: publicUser(await ctx.db.get(role === "guest" ? b.hostId : b.guestId)),
      }))
    );
  },
});

/** Which completed booking (if any) lets the caller review this listing now. */
export const canReview = query({
  args: { listingId: v.id("listings") },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) return { bookingId: null };
    const now = Date.now();
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_guest_status", (q) => q.eq("guestId", user._id).eq("status", "completed"))
      .order("desc")
      .take(100);
    const b = rows.find(
      (r) => r.listingId === args.listingId && !r.guestReviewed && !!r.reviewWindowEndsAt && r.reviewWindowEndsAt > now
    );
    return { bookingId: b?._id ?? null };
  },
});

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

export const publishForBooking = internalMutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const b = await ctx.db.get(args.bookingId);
    if (!b) return { published: false };
    const bothIn = !!b.guestReviewed && !!b.hostReviewed;
    const windowClosed = !!b.reviewWindowEndsAt && b.reviewWindowEndsAt <= Date.now();
    if (!bothIn && !windowClosed) return { published: false };
    return { published: await publishBoth(ctx, b) };
  },
});

export const recomputeListingRatingInternal = internalMutation({
  args: { listingId: v.id("listings") },
  handler: async (ctx, args) => {
    await recomputeListingRating(ctx, args.listingId);
    return null;
  },
});
