import { recordPerformance } from "./lib/performance";
import { inquiryStatus } from "./validators/bookings";
import {
  recordBookingEvent,
  bookingRevision,
  reviewableBooking,
  notifyBookingEvent,
} from "./lib/bookings";
import { sendListingMessage } from "./lib/messaging";
import { publiclyVisible } from "./lib/publication";
import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { recordDemand } from "./lib/market";
import { demandShape } from "../lib/market-insights";
import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { requireMessagingAllowed } from "./lib/messageAccess";
import { isAccountBlocked, requireUser } from "./lib/auth";
import { canTravel } from "./lib/accountRoles";
import {
  DAY,
  OFFER_TTL,
  REQUEST_TTL,
  answerBy,
  isAvailable,
  isPastAnswerBy,
  validateStay,
} from "../lib/stays";
import { userError } from "./lib/errors";
import { rateLimit } from "./lib/rateLimit";

/** 04-backend-audit H3: stay requests per traveler account per day. */
export const INQUIRIES_PER_DAY = 10;
/** Special offers per owner account per day. */
export const OFFERS_PER_DAY = 20;
const UUID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const today = () => Math.floor(Date.now() / DAY) * DAY;

const status = inquiryStatus;
const summary = v.object({
  _id: v.id("bookingInquiries"),
  listingId: v.id("listings"),
  tenantId: v.id("users"),
  landlordId: v.id("users"),
  title: v.string(),
  otherName: v.string(),
  moveIn: v.number(),
  moveOut: v.number(),
  occupants: v.number(),
  pets: v.boolean(),
  message: v.string(),
  status,
  createdAt: v.number(),
  canReview: v.boolean(),
  lifecycleRevision: v.number(),
  pendingBookingChangeId: v.optional(v.id("bookingChanges")),
  cancelledEffectiveEnd: v.optional(v.number()),
  expiresAt: v.optional(v.number()),
  origin: v.optional(v.literal("offer")),
  offerMonthlyRateCents: v.optional(v.number()),
});

export const create = mutation({
  args: {
    listingId: v.id("listings"),
    clientRequestId: v.optional(v.string()),
    moveIn: v.number(),
    moveOut: v.number(),
    occupants: v.number(),
    pets: v.boolean(),
    message: v.string(),
  },
  returns: v.id("bookingInquiries"),
  handler: async (ctx, args) => {
    const tenant = await requireUser(ctx);
    if (!canTravel(tenant)) throw userError("A traveler account is required to request a stay.");
    if (args.clientRequestId !== undefined) {
      if (
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
          args.clientRequestId,
        )
      )
        throw userError("Invalid inquiry send reference.");
      const previous = await ctx.db
        .query("bookingInquiries")
        .withIndex("by_tenant_request", (q) =>
          q
            .eq("tenantId", tenant._id)
            .eq("clientRequestId", args.clientRequestId),
        )
        .unique();
      if (previous) {
        const original = previous.originalRequest;
        if (
          !original ||
          previous.listingId !== args.listingId ||
          original.moveIn !== args.moveIn ||
          original.moveOut !== args.moveOut ||
          original.occupants !== args.occupants ||
          original.pets !== args.pets ||
          original.message !== args.message.trim()
        )
          throw userError(
            "Inquiry send reference already used for another request.",
          );
        // Recover the original acknowledgement, without creating work or reapplying
        // current availability gates to a request that has already been saved.
        return previous._id;
      }
    }
    // Counted only when the request is saved: a rejected request rolls back.
    await rateLimit(ctx, `inquiry:${tenant._id}`, {
      max: INQUIRIES_PER_DAY,
      windowMs: DAY,
      message: `You can send up to ${INQUIRIES_PER_DAY} stay requests a day. Try again tomorrow, or message an owner you’ve already contacted.`,
    });
    const listing = await ctx.db.get(args.listingId);
    if (!listing || !(await publiclyVisible(ctx, listing)))
      throw userError("This listing is unavailable.");
    if (tenant._id === listing.landlordId)
      throw userError("You cannot inquire about your own property.");
    await requireMessagingAllowed(ctx, tenant._id, listing.landlordId);
    validateStay(args.moveIn, args.moveOut, Math.max(1, listing.minStay) * 30);
    if (args.moveIn < Math.floor(Date.now() / DAY) * DAY)
      throw userError("Move-in cannot be in the past.");
    if (
      !Number.isInteger(args.occupants) ||
      args.occupants < 1 ||
      args.occupants > 30
    )
      throw userError("Enter 1–30 occupants.");
    if (
      listing.maxOccupancy !== undefined &&
      args.occupants > listing.maxOccupancy
    )
      throw userError("This party exceeds the maximum occupancy.");
    if (args.pets && !listing.petFriendly)
      throw userError("This property does not allow pets.");
    const message = args.message.trim();
    if (!message || message.length > 2000)
      throw userError("Enter a message of up to 2,000 characters.");
    const blocks = await ctx.db
      .query("availabilityBlocks")
      .withIndex("by_listing_end", (q) =>
        q.eq("listingId", listing._id).gt("endDate", args.moveIn),
      )
      .take(4001);
    if (blocks.length > 4000)
      throw userError("Please contact the owner to confirm availability.");
    if (!isAvailable(listing, blocks, args.moveIn, args.moveOut))
      throw userError("These dates are unavailable.");
    const pending = await ctx.db
      .query("bookingInquiries")
      .withIndex("by_listing_tenant_status_dates", (q) =>
        q
          .eq("listingId", listing._id)
          .eq("tenantId", tenant._id)
          .eq("status", "pending")
          .eq("moveIn", args.moveIn)
          .eq("moveOut", args.moveOut),
      )
      .first();
    if (pending)
      throw userError("You have already sent an inquiry for these dates.");
    await recordDemand(
      ctx,
      "inquiry",
      `account:${tenant._id}`,
      demandShape({
        city: listing.city,
        state: listing.state,
        bedrooms: listing.bedrooms,
        maxPrice: listing.price,
        propertyType: listing.propertyType,
        petFriendly: args.pets,
        moveIn: args.moveIn,
        moveOut: args.moveOut,
      }),
    );
    await recordPerformance(ctx, listing, "bookingRequests");
    const id = await ctx.db.insert("bookingInquiries", {
      ...args,
      message,
      tenantId: tenant._id,
      landlordId: listing.landlordId,
      status: "pending",
      lifecycleRevision: 0,
      expiresAt: answerBy(Date.now(), args.moveIn, REQUEST_TTL),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      originalRequest: {
        moveIn: args.moveIn,
        moveOut: args.moveOut,
        occupants: args.occupants,
        pets: args.pets,
        message,
        createdAt: Date.now(),
      },
    });
    await sendListingMessage(ctx, {
      senderId: tenant._id,
      receiverId: listing.landlordId,
      listingId: listing._id,
      content: message,
      origin: "property",
      rentalInquiryId: id,
      inAppNotify: false,
    });
    await recordBookingEvent(
      ctx,
      (await ctx.db.get(id))!,
      tenant._id,
      "inquiry_created",
      "Traveler sent a dated booking inquiry",
      { notify: false },
    );
    return id;
  },
});

export const getMine = query({
  args: {
    as: v.union(v.literal("tenant"), v.literal("landlord")),
    paginationOpts: paginationOptsValidator,
  },
  returns: v.object({
    page: v.array(summary),
    continueCursor: v.string(),
    isDone: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const result = await (
      args.as === "landlord"
        ? ctx.db
            .query("bookingInquiries")
            .withIndex("by_landlordId", (q) => q.eq("landlordId", user._id))
        : ctx.db
            .query("bookingInquiries")
            .withIndex("by_tenantId", (q) => q.eq("tenantId", user._id))
    )
      .order("desc")
      .paginate({
        ...args.paginationOpts,
        numItems: Math.min(30, args.paginationOpts.numItems),
      });
    const page = await Promise.all(
      result.page.map(async (i) => {
        const listing = await ctx.db.get(i.listingId);
        const other = await ctx.db.get(
          args.as === "landlord" ? i.tenantId : i.landlordId,
        );
        return {
          _id: i._id,
          listingId: i.listingId,
          tenantId: i.tenantId,
          landlordId: i.landlordId,
          title: listing?.title ?? "Unavailable property",
          otherName: other?.displayName ?? other?.name ?? "Member",
          moveIn: i.moveIn,
          moveOut: i.moveOut,
          occupants: i.occupants,
          pets: i.pets,
          message: i.message,
          status: i.status,
          createdAt: i.createdAt,
          canReview: reviewableBooking(i),
          lifecycleRevision: bookingRevision(i),
          pendingBookingChangeId: i.pendingBookingChangeId,
          cancelledEffectiveEnd: i.cancelledEffectiveEnd,
          expiresAt: i.expiresAt,
          origin: i.origin,
          offerMonthlyRateCents: i.offerMonthlyRateCents,
        };
      }),
    );
    return {
      page,
      continueCursor: result.continueCursor,
      isDone: result.isDone,
    };
  },
});

export const respond = mutation({
  args: {
    id: v.id("bookingInquiries"),
    decision: v.union(
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("withdrawn"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const inquiry = await ctx.db.get(args.id);
    if (!inquiry) throw userError("Inquiry not found.");
    if (
      args.decision === "withdrawn"
        ? user._id !== inquiry.tenantId
        : user._id !== inquiry.landlordId
    ) {
      throw userError("You cannot change this inquiry.");
    }
    if (inquiry.status === "offered")
      throw userError("Answer this special offer from its offer controls.");
    if (inquiry.status !== "pending")
      throw userError("This inquiry has already been resolved.");
    if (args.decision === "accepted" && inquiry.moveIn < today())
      throw userError(
        "This inquiry’s move-in date has passed. Request current dates before confirming.",
      );
    if (isPastAnswerBy(inquiry))
      throw userError("This request has expired.");
    if (args.decision === "accepted") {
      await requireMessagingAllowed(ctx, inquiry.tenantId, inquiry.landlordId);
      const listing = await ctx.db.get(inquiry.listingId);
      if (!listing || !(await publiclyVisible(ctx, listing)))
        throw userError("This property is unavailable.");
      if (
        (inquiry.pets && !listing.petFriendly) ||
        (listing.maxOccupancy !== undefined &&
          inquiry.occupants > listing.maxOccupancy)
      )
        throw userError("The party no longer meets the property rules.");
      const blocks = await ctx.db
        .query("availabilityBlocks")
        .withIndex("by_listing_end", (q) =>
          q.eq("listingId", listing._id).gt("endDate", inquiry.moveIn),
        )
        .take(4001);
      if (
        blocks.length > 4000 ||
        !isAvailable(listing, blocks, inquiry.moveIn, inquiry.moveOut)
      ) {
        throw userError("These dates are no longer available.");
      }
      // The conflict check and block write share a Convex transaction: concurrent accepts cannot double-book.
      const availabilityBlockId = await ctx.db.insert("availabilityBlocks", {
        listingId: listing._id,
        inquiryId: inquiry._id,
        startDate: inquiry.moveIn,
        endDate: inquiry.moveOut,
        type: "booked",
        note: "Accepted booking inquiry",
        createdAt: Date.now(),
      });
      await ctx.db.patch(inquiry._id, {
        availabilityBlockId,
        minimumStayDaysAtConfirmation: Math.max(1, listing.minStay) * 30,
      });
    }
    await ctx.db.patch(inquiry._id, {
      status: args.decision,
      expiresAt: undefined,
      lifecycleRevision: bookingRevision(inquiry) + 1,
      updatedAt: Date.now(),
    });
    await recordBookingEvent(
      ctx,
      inquiry,
      user._id,
      args.decision === "accepted" ? "confirmed" : args.decision,
      args.decision === "accepted"
        ? "Owner confirmed the requested dates and reserved this unit’s calendar"
        : "Inquiry " + args.decision,
      { revision: bookingRevision(inquiry) + 1 },
    );
    return null;
  },
});


/** Reads the calendar and checks dates, relaxed only where the host decides. */
async function requireOfferableDates(
  ctx: MutationCtx,
  listing: Doc<"listings">,
  moveIn: number,
  moveOut: number,
) {
  // A host may offer a shorter stay than the listing's minimum (never under the
  // platform's 30 days) and dates before the listed availability.
  validateStay(moveIn, moveOut, 30);
  if (moveIn < today()) throw userError("Move-in cannot be in the past.");
  const blocks = await ctx.db
    .query("availabilityBlocks")
    .withIndex("by_listing_end", (q) =>
      q.eq("listingId", listing._id).gt("endDate", moveIn),
    )
    .take(4001);
  if (
    blocks.length > 4000 ||
    !isAvailable(
      {
        ...listing,
        minStay: 1,
        availableFrom: Math.min(listing.availableFrom, moveIn),
      },
      blocks,
      moveIn,
      moveOut,
    )
  )
    throw userError("These dates are not available on your calendar.");
}

function requireParty(
  listing: Doc<"listings">,
  occupants: number,
  pets: boolean,
) {
  if (!Number.isInteger(occupants) || occupants < 1 || occupants > 30)
    throw userError("Enter 1–30 occupants.");
  if (listing.maxOccupancy !== undefined && occupants > listing.maxOccupancy)
    throw userError("This party exceeds the maximum occupancy.");
  if (pets && !listing.petFriendly)
    throw userError("This property does not allow pets.");
}

const offerRate = (cents: number) => {
  if (!Number.isSafeInteger(cents) || cents < 10_000 || cents > 10_000_000)
    throw userError("Enter a monthly rate between $100 and $100,000.");
  return cents;
};

/**
 * Host special offer (03 2.2, 7b): proposes dates and a monthly rate to the
 * traveler of an existing conversation. The traveler accepts or declines it
 * with `respondToOffer`; it expires after OFFER_TTL. When `replacesInquiryId`
 * names that traveler's open request for the same rental, the request is
 * closed as answered by the offer.
 */
export const sendOffer = mutation({
  args: {
    conversationId: v.id("conversations"),
    moveIn: v.number(),
    moveOut: v.number(),
    occupants: v.number(),
    pets: v.boolean(),
    monthlyRateCents: v.number(),
    message: v.string(),
    clientRequestId: v.string(),
    replacesInquiryId: v.optional(v.id("bookingInquiries")),
  },
  returns: v.id("bookingInquiries"),
  handler: async (ctx, args) => {
    const host = await requireUser(ctx);
    if (!UUID.test(args.clientRequestId))
      throw userError("Invalid offer send reference.");
    const conv = await ctx.db.get(args.conversationId);
    if (!conv || conv.landlordId !== host._id)
      throw userError("Only the owner in this conversation can send a special offer.");
    const previous = await ctx.db
      .query("bookingInquiries")
      .withIndex("by_tenant_request", (q) =>
        q.eq("tenantId", conv.tenantId).eq("clientRequestId", args.clientRequestId),
      )
      .unique();
    if (previous) {
      if (
        previous.origin !== "offer" ||
        previous.landlordId !== host._id ||
        previous.listingId !== conv.listingId ||
        previous.offeredMoveIn !== args.moveIn ||
        previous.offeredMoveOut !== args.moveOut ||
        previous.offerMonthlyRateCents !== args.monthlyRateCents
      )
        throw userError("Offer send reference already used for another offer.");
      return previous._id;
    }
    const listing = await ctx.db.get(conv.listingId);
    if (!listing || listing.landlordId !== host._id || !(await publiclyVisible(ctx, listing)))
      throw userError("Only a published rental can receive a special offer.");
    const traveler = await ctx.db.get(conv.tenantId);
    if (!traveler || !canTravel(traveler) || isAccountBlocked(traveler))
      throw userError("This traveler can no longer receive offers.");
    await requireMessagingAllowed(ctx, host._id, traveler._id);
    requireParty(listing, args.occupants, args.pets);
    const rate = offerRate(args.monthlyRateCents);
    const note = args.message.trim();
    if (note.length > 2000)
      throw userError("Enter a message of up to 2,000 characters.");
    await requireOfferableDates(ctx, listing, args.moveIn, args.moveOut);
    const open = await ctx.db
      .query("bookingInquiries")
      .withIndex("by_listing_tenant_status_dates", (q) =>
        q.eq("listingId", listing._id).eq("tenantId", traveler._id).eq("status", "offered"),
      )
      .first();
    if (open && !isPastAnswerBy(open))
      throw userError("Withdraw your current offer to this traveler before sending another.");
    const replaced = args.replacesInquiryId
      ? await ctx.db.get(args.replacesInquiryId)
      : null;
    if (
      args.replacesInquiryId &&
      (!replaced ||
        replaced.status !== "pending" ||
        replaced.listingId !== listing._id ||
        replaced.tenantId !== traveler._id ||
        replaced.landlordId !== host._id)
    )
      throw userError("The request this offer answers is no longer open.");
    await rateLimit(ctx, `offer:${host._id}`, {
      max: OFFERS_PER_DAY,
      windowMs: DAY,
      message: `You can send up to ${OFFERS_PER_DAY} special offers a day. Try again tomorrow.`,
    });
    const now = Date.now();
    const id = await ctx.db.insert("bookingInquiries", {
      clientRequestId: args.clientRequestId,
      conversationId: conv._id,
      listingId: listing._id,
      tenantId: traveler._id,
      landlordId: host._id,
      moveIn: args.moveIn,
      moveOut: args.moveOut,
      occupants: args.occupants,
      pets: args.pets,
      message: note,
      status: "offered",
      origin: "offer",
      offerMonthlyRateCents: rate,
      offeredMoveIn: args.moveIn,
      offeredMoveOut: args.moveOut,
      expiresAt: answerBy(now, args.moveIn, OFFER_TTL),
      lifecycleRevision: 0,
      createdAt: now,
      updatedAt: now,
    });
    if (replaced) {
      await ctx.db.patch(replaced._id, {
        status: "declined",
        expiresAt: undefined,
        lifecycleRevision: bookingRevision(replaced) + 1,
        updatedAt: now,
      });
      // The offer below is the traveler's notice; this row keeps the history.
      await recordBookingEvent(
        ctx,
        replaced,
        host._id,
        "declined",
        "Owner answered this request with a special offer",
        { revision: bookingRevision(replaced) + 1, notify: false, inApp: false },
      );
    }
    const offer = (await ctx.db.get(id))!;
    await sendListingMessage(ctx, {
      senderId: host._id,
      receiverId: traveler._id,
      listingId: listing._id,
      content:
        note ||
        "I’ve sent you a special offer for this rental. Open it to review the dates and monthly rate.",
      origin: "inbox",
      rentalInquiryId: id,
      inAppNotify: false,
    });
    await recordBookingEvent(
      ctx,
      offer,
      host._id,
      "offer_sent",
      "Owner sent a special offer",
    );
    return id;
  },
});

/**
 * The traveler accepts or declines a special offer; the owner may withdraw it.
 * Acceptance re-checks the calendar and reserves it in the same transaction.
 */
export const respondToOffer = mutation({
  args: {
    id: v.id("bookingInquiries"),
    decision: v.union(
      v.literal("accepted"),
      v.literal("declined"),
      v.literal("withdrawn"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const offer = await ctx.db.get(args.id);
    if (!offer || offer.origin !== "offer")
      throw userError("Special offer not found.");
    if (
      args.decision === "withdrawn"
        ? user._id !== offer.landlordId
        : user._id !== offer.tenantId
    )
      throw userError("You cannot change this offer.");
    if (offer.status !== "offered")
      throw userError("This offer has already been answered.");
    if (isPastAnswerBy(offer)) throw userError("This offer has expired.");
    const revision = bookingRevision(offer) + 1;
    if (args.decision === "accepted") {
      await requireMessagingAllowed(ctx, offer.tenantId, offer.landlordId);
      if (offer.moveIn < today())
        throw userError("This offer’s move-in date has passed.");
      const listing = await ctx.db.get(offer.listingId);
      if (
        !listing ||
        listing.landlordId !== offer.landlordId ||
        !(await publiclyVisible(ctx, listing))
      )
        throw userError("This property is unavailable.");
      requireParty(listing, offer.occupants, offer.pets);
      await requireOfferableDates(ctx, listing, offer.moveIn, offer.moveOut).catch(
        () => {
          throw userError("These dates are no longer available.");
        },
      );
      // Same transaction as the conflict check: two accepts cannot double-book.
      const availabilityBlockId = await ctx.db.insert("availabilityBlocks", {
        listingId: listing._id,
        inquiryId: offer._id,
        startDate: offer.moveIn,
        endDate: offer.moveOut,
        type: "booked",
        note: "Accepted special offer",
        createdAt: Date.now(),
      });
      await ctx.db.patch(offer._id, {
        availabilityBlockId,
        minimumStayDaysAtConfirmation: 30,
      });
    }
    await ctx.db.patch(offer._id, {
      status: args.decision,
      expiresAt: undefined,
      lifecycleRevision: revision,
      updatedAt: Date.now(),
    });
    await recordBookingEvent(
      ctx,
      offer,
      user._id,
      args.decision === "accepted"
        ? "offer_accepted"
        : args.decision === "declined"
          ? "offer_declined"
          : "withdrawn",
      args.decision === "accepted"
        ? "Traveler accepted the special offer; the dates are reserved"
        : args.decision === "declined"
          ? "Traveler declined the special offer"
          : "Owner withdrew the special offer",
      { revision },
    );
    if (args.decision === "accepted")
      await ctx.scheduler.runAfter(0, internal.housingRequests.scanListing, {
        listingId: offer.listingId,
        cursor: null,
      });
    return null;
  },
});

const EXPIRE_BATCH = 100;

async function expireOne(ctx: MutationCtx, i: Doc<"bookingInquiries">) {
  const revision = bookingRevision(i) + 1;
  await ctx.db.patch(i._id, {
    status: "expired",
    lifecycleRevision: revision,
    updatedAt: Date.now(),
  });
  // An unanswered request is the owner's miss (its email goes to the traveler);
  // an unanswered offer is the traveler's (its email goes to the owner).
  const offer = i.origin === "offer";
  await recordBookingEvent(
    ctx,
    i,
    offer ? i.tenantId : i.landlordId,
    "expired",
    offer
      ? "The traveler did not answer this special offer in time"
      : "The owner did not answer this stay request in time",
    { revision },
  );
  await notifyBookingEvent(ctx, i, offer ? i.tenantId : i.landlordId, "expired", {
    title: offer ? "A special offer expired" : "You missed a stay request",
  });
}

/**
 * Moves requests and offers past `expiresAt` to `expired` (crons.ts, every 15
 * minutes). An expired request counts against the owner's response rate
 * through its unanswered conversation (convex/lib/responsiveness.ts measures
 * the first owner reply in the thread). Bounded per run; reschedules itself
 * while a full batch was found.
 */
export const expireStale = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    let expired = 0,
      full = false;
    for (const status of ["pending", "offered"] as const) {
      const due = await ctx.db
        .query("bookingInquiries")
        .withIndex("by_status_expires", (q) =>
          q.eq("status", status).gt("expiresAt", 0).lte("expiresAt", now),
        )
        .take(EXPIRE_BATCH);
      if (due.length === EXPIRE_BATCH) full = true;
      for (const i of due) {
        if (!isPastAnswerBy(i, now)) continue;
        await expireOne(ctx, i);
        expired++;
      }
    }
    if (full)
      await ctx.scheduler.runAfter(0, internal.inquiries.expireStale, {});
    return expired;
  },
});

/**
 * One-time operator backfill: gives requests created before expiry shipped an
 * answer-by time of REQUEST_TTL from now (or now, when move-in has passed), so
 * owners get the full window instead of a mass expiry at deploy. Run with
 * `npx convex run inquiries:backfillExpiry '{"cursor":null}'`; it pages itself.
 */
export const backfillExpiry = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: v.object({ updated: v.number(), isDone: v.boolean() }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const page = await ctx.db
      .query("bookingInquiries")
      .withIndex("by_status_created", (q) => q.eq("status", "pending"))
      .paginate({ cursor: args.cursor, numItems: 100 });
    let updated = 0;
    for (const i of page.page) {
      if (i.expiresAt !== undefined) continue;
      await ctx.db.patch(i._id, {
        expiresAt: i.moveIn + DAY <= now ? now : answerBy(now, i.moveIn, REQUEST_TTL),
      });
      updated++;
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.inquiries.backfillExpiry, {
        cursor: page.continueCursor,
      });
    return { updated, isDone: page.isDone };
  },
});
