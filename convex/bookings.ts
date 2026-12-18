import { v } from "convex/values";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { audit, getCurrentUser, publicUser, requireUser } from "./lib/auth";
import { rateLimit } from "./lib/rateLimit";
import { notify } from "./lib/notify";
import {
  HOUR_MS,
  OFFER_TTL_MS,
  REVEAL_STATUSES,
  REVIEW_WINDOW_MS,
  STATUS_GROUPS,
  DAY_MS,
  allowedActions,
  bookingLink,
  cleanOptional,
  cleanText,
  findConflict,
  fmtDate,
  listingCard,
  startOfUtcDay,
  totalEstimate,
  validateStay,
  type BookingStatus,
} from "./lib/bookingRules";
import { getOrCreateConversation, postMessage } from "./lib/conversations";

/**
 * Booking lifecycle (ADR-004).
 *
 * requested -accept-> accepted -confirm-> confirmed -cron-> active -cron-> completed
 * requested -decline-> declined | -withdraw-> withdrawn | -48h-> expired
 * offered (host special offer) -confirm-> confirmed | -48h-> expired
 * accepted/offered/confirmed -cancel-> cancelled
 */

const statusGroup = v.union(v.literal("upcoming"), v.literal("past"), v.literal("pending"));
const MAX_MESSAGE = 2000;
const MAX_REASON = 1000;
const CRON_BATCH = 100;

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Posts a system message into the booking's conversation (creating/linking one if needed). */
async function systemMessage(ctx: MutationCtx, booking: Doc<"bookings">, actorId: Id<"users">, content: string) {
  let conv = booking.conversationId ? await ctx.db.get(booking.conversationId) : null;
  if (!conv) {
    const listing = await ctx.db.get(booking.listingId);
    if (!listing) return;
    conv = await getOrCreateConversation(ctx, listing, booking.guestId);
    await ctx.db.patch(booking._id, { conversationId: conv._id });
  }
  await postMessage(ctx, conv, { senderId: actorId, content, kind: "system", bookingId: booking._id });
}

async function setStatus(ctx: MutationCtx, booking: Doc<"bookings">, status: BookingStatus, extra: Partial<Doc<"bookings">> = {}) {
  await ctx.db.patch(booking._id, { status, updatedAt: Date.now(), ...extra });
}

async function removeBookedBlocks(ctx: MutationCtx, bookingId: Id<"bookings">) {
  const blocks = await ctx.db
    .query("availabilityBlocks")
    .withIndex("by_booking", (q) => q.eq("bookingId", bookingId))
    .take(20);
  for (const b of blocks) await ctx.db.delete(b._id);
}

/**
 * Rolling host response stats, bounded O(1): exponential moving averages.
 * responded=false is recorded when a request expires without a host answer.
 */
async function recordHostResponse(ctx: MutationCtx, hostId: Id<"users">, responded: boolean, hours?: number) {
  const host = await ctx.db.get(hostId);
  if (!host) return;
  const prevRate = host.responseRate;
  const responseRate = prevRate === undefined ? (responded ? 1 : 0) : prevRate * 0.9 + (responded ? 0.1 : 0);
  const patch: Partial<Doc<"users">> = { responseRate: Math.round(responseRate * 1000) / 1000 };
  if (responded && hours !== undefined) {
    const prev = host.responseTimeHours;
    const next = prev === undefined ? hours : prev * 0.8 + hours * 0.2;
    patch.responseTimeHours = Math.round(next * 10) / 10;
  }
  await ctx.db.patch(hostId, patch);
}

async function loadBooking(ctx: QueryCtx | MutationCtx, bookingId: Id<"bookings">) {
  const booking = await ctx.db.get(bookingId);
  if (!booking) throw new Error("Booking not found");
  return booking;
}

function requireRole(booking: Doc<"bookings">, user: Doc<"users">, role: "guest" | "host") {
  const ok = role === "guest" ? booking.guestId === user._id : booking.hostId === user._id;
  if (!ok) throw new Error(role === "guest" ? "Only the guest can do that." : "Only the host can do that.");
}

function stillLive(booking: Doc<"bookings">) {
  if (booking.expiresAt && booking.expiresAt <= Date.now()) throw new Error("This request has expired.");
}

const range = (b: { checkIn: number; checkOut: number }) => `${fmtDate(b.checkIn)} to ${fmtDate(b.checkOut)}`;

// ---------------------------------------------------------------------------
// Guest
// ---------------------------------------------------------------------------

export const request = mutation({
  args: {
    listingId: v.id("listings"),
    checkIn: v.number(),
    checkOut: v.number(),
    guests: v.number(),
    pets: v.boolean(),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const message = cleanText(args.message, "Message", MAX_MESSAGE);
    const listing = await ctx.db.get(args.listingId);
    if (!listing || listing.status !== "active") throw new Error("Listing not found");
    if (listing.landlordId === user._id) throw new Error("You cannot book your own listing.");
    validateStay(listing, args);
    await rateLimit(ctx, `booking:${user._id}`, 10, HOUR_MS);

    // One open request per guest per listing.
    const open = await ctx.db
      .query("bookings")
      .withIndex("by_guest_status", (q) => q.eq("guestId", user._id).eq("status", "requested"))
      .take(50);
    if (open.some((b) => b.listingId === listing._id)) {
      throw new Error("You already have a pending request for this place.");
    }
    const conflict = await findConflict(ctx, listing._id, args.checkIn, args.checkOut);
    if (conflict) throw new Error(conflict);

    const now = Date.now();
    const conv = await getOrCreateConversation(ctx, listing, user._id);
    const bookingId = await ctx.db.insert("bookings", {
      listingId: listing._id,
      guestId: user._id,
      hostId: listing.landlordId,
      conversationId: conv._id,
      status: "requested",
      checkIn: args.checkIn,
      checkOut: args.checkOut,
      guests: args.guests,
      pets: args.pets,
      monthlyRate: listing.price,
      securityDeposit: listing.securityDeposit,
      cleaningFee: listing.cleaningFee,
      totalEstimate: totalEstimate(listing.price, args.checkIn, args.checkOut, listing.cleaningFee),
      message,
      expiresAt: now + OFFER_TTL_MS,
      createdAt: now,
      updatedAt: now,
    });
    const booking = (await ctx.db.get(bookingId))!;
    await systemMessage(
      ctx,
      booking,
      user._id,
      `Booking requested for ${range(booking)} (${booking.guests} guest${booking.guests === 1 ? "" : "s"}${booking.pets ? ", with pets" : ""}). Estimated total ${money(booking.totalEstimate)}.`
    );
    const fresh = (await ctx.db.get(conv._id))!;
    await postMessage(ctx, fresh, { senderId: user._id, content: message, bookingId });
    const guestName = publicUser(user)?.name ?? "A guest";
    await notify(ctx, listing.landlordId, {
      type: "booking_requested",
      title: `${guestName} requested to book ${listing.title.slice(0, 80)}`,
      body: `${range(booking)}. Respond within 48 hours.`,
      link: bookingLink(bookingId),
      email: {
        subject: `New booking request: ${listing.title.slice(0, 80)}`,
        paragraphs: [
          `${guestName} would like to stay ${range(booking)}.`,
          `Estimated total: ${money(booking.totalEstimate)}. The request expires in 48 hours.`,
        ],
        ctaLabel: "Review request",
      },
    });
    return bookingId;
  },
});

export const confirm = mutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const booking = await loadBooking(ctx, args.bookingId);
    requireRole(booking, user, "guest");
    if (booking.status !== "accepted" && booking.status !== "offered") throw new Error("This booking cannot be confirmed.");
    stillLive(booking);
    if (booking.checkIn < startOfUtcDay(Date.now())) throw new Error("Check-in date has passed.");
    const listing = await ctx.db.get(booking.listingId);
    if (!listing || listing.status !== "active") throw new Error("This place is no longer available.");
    const conflict = await findConflict(ctx, booking.listingId, booking.checkIn, booking.checkOut, booking._id);
    if (conflict) throw new Error(conflict);
    const now = Date.now();
    await setStatus(ctx, booking, "confirmed", { confirmedAt: now, expiresAt: undefined });
    await ctx.db.insert("availabilityBlocks", {
      listingId: booking.listingId,
      startDate: booking.checkIn,
      endDate: booking.checkOut,
      type: "booked",
      bookingId: booking._id,
      createdAt: now,
    });
    await systemMessage(ctx, booking, user._id, `Booking confirmed for ${range(booking)}.`);
    await notify(ctx, booking.hostId, {
      type: "booking_confirmed",
      title: `Booking confirmed at ${listing.title.slice(0, 80)}`,
      body: range(booking),
      link: bookingLink(booking._id),
      email: {
        subject: `Booking confirmed: ${range(booking)}`,
        paragraphs: [`Your guest confirmed the stay ${range(booking)}. The dates are now blocked on your calendar.`],
        ctaLabel: "View reservation",
      },
    });
    return null;
  },
});

export const withdraw = mutation({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const booking = await loadBooking(ctx, args.bookingId);
    requireRole(booking, user, "guest");
    if (booking.status !== "requested") throw new Error("Only pending requests can be withdrawn.");
    await setStatus(ctx, booking, "withdrawn", { expiresAt: undefined });
    await systemMessage(ctx, booking, user._id, `Booking request for ${range(booking)} was withdrawn.`);
    await notify(ctx, booking.hostId, {
      type: "booking_withdrawn",
      title: "A booking request was withdrawn",
      body: range(booking),
      link: bookingLink(booking._id),
    });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Host
// ---------------------------------------------------------------------------

export const accept = mutation({
  args: { bookingId: v.id("bookings"), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const note = cleanOptional(args.note, "Note", MAX_REASON);
    const booking = await loadBooking(ctx, args.bookingId);
    requireRole(booking, user, "host");
    if (booking.status !== "requested") throw new Error("Only pending requests can be accepted.");
    stillLive(booking);
    if (booking.checkIn < startOfUtcDay(Date.now())) throw new Error("Check-in date has passed.");
    const listing = await ctx.db.get(booking.listingId);
    if (!listing || listing.status !== "active") throw new Error("This listing is not active.");
    const conflict = await findConflict(ctx, booking.listingId, booking.checkIn, booking.checkOut, booking._id);
    if (conflict) throw new Error(conflict);
    const now = Date.now();
    await setStatus(ctx, booking, "accepted", { respondedAt: now, hostNote: note, expiresAt: now + OFFER_TTL_MS });
    await recordHostResponse(ctx, booking.hostId, true, (now - booking.createdAt) / HOUR_MS);
    await systemMessage(ctx, booking, user._id, `Host accepted the request for ${range(booking)}. Confirm within 48 hours to reserve.${note ? `\n\n${note}` : ""}`);
    await notify(ctx, booking.guestId, {
      type: "booking_accepted",
      title: "Your booking request was accepted",
      body: `Confirm ${range(booking)} within 48 hours.`,
      link: bookingLink(booking._id),
      email: {
        subject: "Your booking request was accepted",
        paragraphs: [`The host accepted your request for ${range(booking)}.`, "Confirm within 48 hours to reserve the dates."],
        ctaLabel: "Confirm booking",
      },
    });
    return null;
  },
});

export const decline = mutation({
  args: { bookingId: v.id("bookings"), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const reason = cleanOptional(args.reason, "Reason", MAX_REASON);
    const booking = await loadBooking(ctx, args.bookingId);
    requireRole(booking, user, "host");
    if (booking.status !== "requested") throw new Error("Only pending requests can be declined.");
    const now = Date.now();
    await setStatus(ctx, booking, "declined", { respondedAt: now, declineReason: reason, expiresAt: undefined });
    await recordHostResponse(ctx, booking.hostId, true, (now - booking.createdAt) / HOUR_MS);
    await systemMessage(ctx, booking, user._id, `Host declined the request for ${range(booking)}.${reason ? `\n\n${reason}` : ""}`);
    await notify(ctx, booking.guestId, {
      type: "booking_declined",
      title: "Your booking request was declined",
      body: reason ?? range(booking),
      link: bookingLink(booking._id),
      email: {
        subject: "Your booking request was declined",
        paragraphs: [`The host could not accommodate ${range(booking)}.`, ...(reason ? [reason] : []), "Keep searching: there are more places available."],
        ctaLabel: "View details",
      },
    });
    return null;
  },
});

/** Host special offer to the guest of an existing conversation. */
export const sendOffer = mutation({
  args: {
    conversationId: v.id("conversations"),
    listingId: v.id("listings"),
    checkIn: v.number(),
    checkOut: v.number(),
    monthlyRate: v.number(),
    message: v.string(),
    guests: v.optional(v.number()),
    pets: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const message = cleanText(args.message, "Message", MAX_MESSAGE);
    const conv = await ctx.db.get(args.conversationId);
    if (!conv || conv.landlordId !== user._id) throw new Error("Conversation not found");
    const listing = await ctx.db.get(args.listingId);
    if (!listing || listing.landlordId !== user._id) throw new Error("Listing not found");
    if (listing.status !== "active") throw new Error("Only active listings can be offered.");
    if (!Number.isFinite(args.monthlyRate) || args.monthlyRate < 1 || args.monthlyRate > 100_000) {
      throw new Error("Monthly rate must be between $1 and $100,000.");
    }
    const stay = { checkIn: args.checkIn, checkOut: args.checkOut, guests: args.guests ?? 1, pets: args.pets ?? false };
    validateStay(listing, stay, Date.now(), { enforceStayLength: false });
    await rateLimit(ctx, `booking:${user._id}`, 10, HOUR_MS);
    const conflict = await findConflict(ctx, listing._id, args.checkIn, args.checkOut);
    if (conflict) throw new Error(conflict);
    const now = Date.now();
    const targetConv = listing._id === conv.listingId ? conv : await getOrCreateConversation(ctx, listing, conv.tenantId);
    const monthlyRate = Math.round(args.monthlyRate);
    const bookingId = await ctx.db.insert("bookings", {
      listingId: listing._id,
      guestId: conv.tenantId,
      hostId: user._id,
      conversationId: targetConv._id,
      status: "offered",
      ...stay,
      monthlyRate,
      securityDeposit: listing.securityDeposit,
      cleaningFee: listing.cleaningFee,
      totalEstimate: totalEstimate(monthlyRate, args.checkIn, args.checkOut, listing.cleaningFee),
      message,
      expiresAt: now + OFFER_TTL_MS,
      createdAt: now,
      updatedAt: now,
      respondedAt: now,
    });
    const booking = (await ctx.db.get(bookingId))!;
    await systemMessage(
      ctx,
      booking,
      user._id,
      `Special offer: ${range(booking)} at ${money(monthlyRate)}/month (estimated total ${money(booking.totalEstimate)}). Expires in 48 hours.\n\n${message}`
    );
    await notify(ctx, conv.tenantId, {
      type: "booking_offered",
      title: `Special offer for ${listing.title.slice(0, 80)}`,
      body: `${range(booking)} at ${money(monthlyRate)}/month`,
      link: bookingLink(bookingId),
      email: {
        subject: `You received a special offer: ${listing.title.slice(0, 80)}`,
        paragraphs: [`The host offered ${range(booking)} at ${money(monthlyRate)}/month.`, "The offer expires in 48 hours."],
        ctaLabel: "View offer",
      },
    });
    return bookingId;
  },
});

// ---------------------------------------------------------------------------
// Either party
// ---------------------------------------------------------------------------

export const cancel = mutation({
  args: { bookingId: v.id("bookings"), reason: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const reason = cleanText(args.reason, "Reason", MAX_REASON);
    const booking = await loadBooking(ctx, args.bookingId);
    const by: "guest" | "host" | "admin" | null =
      booking.guestId === user._id ? "guest" : booking.hostId === user._id ? "host" : user.role === "admin" ? "admin" : null;
    if (!by) throw new Error("Booking not found");
    if (!["confirmed", "accepted", "offered"].includes(booking.status)) throw new Error("This booking cannot be cancelled.");
    await setStatus(ctx, booking, "cancelled", { cancelReason: reason, cancelledBy: by, expiresAt: undefined });
    await removeBookedBlocks(ctx, booking._id);
    if (by === "admin") await audit(ctx, user._id, "booking.cancel", { table: "bookings", id: booking._id }, reason);
    const label = by === "guest" ? "Guest" : by === "host" ? "Host" : "Support";
    await systemMessage(ctx, booking, user._id, `${label} cancelled the booking for ${range(booking)}.\n\n${reason}`);
    const recipients = by === "guest" ? [booking.hostId] : by === "host" ? [booking.guestId] : [booking.guestId, booking.hostId];
    for (const to of recipients) {
      await notify(ctx, to, {
        type: "booking_cancelled",
        title: "A booking was cancelled",
        body: `${range(booking)}: ${reason.slice(0, 200)}`,
        link: bookingLink(booking._id),
        email: {
          subject: `Booking cancelled: ${range(booking)}`,
          paragraphs: [`${label} cancelled the booking for ${range(booking)}.`, reason],
          ctaLabel: "View details",
        },
      });
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

function bookingFields(b: Doc<"bookings">) {
  return {
    _id: b._id,
    listingId: b.listingId,
    guestId: b.guestId,
    hostId: b.hostId,
    conversationId: b.conversationId,
    status: b.status,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    guests: b.guests,
    pets: b.pets,
    monthlyRate: b.monthlyRate,
    securityDeposit: b.securityDeposit,
    cleaningFee: b.cleaningFee,
    totalEstimate: b.totalEstimate,
    message: b.message,
    hostNote: b.hostNote,
    declineReason: b.declineReason,
    cancelReason: b.cancelReason,
    cancelledBy: b.cancelledBy,
    expiresAt: b.expiresAt,
    respondedAt: b.respondedAt,
    confirmedAt: b.confirmedAt,
    guestReviewed: b.guestReviewed ?? false,
    hostReviewed: b.hostReviewed ?? false,
    reviewWindowEndsAt: b.reviewWindowEndsAt,
    createdAt: b.createdAt,
  };
}

export const getById = query({
  args: { bookingId: v.id("bookings") },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const b = await ctx.db.get(args.bookingId);
    if (!b) return null;
    const role = b.guestId === user._id ? "guest" : b.hostId === user._id ? "host" : user.role === "admin" ? "admin" : null;
    if (!role) return null;
    const [listing, guest, host] = await Promise.all([ctx.db.get(b.listingId), ctx.db.get(b.guestId), ctx.db.get(b.hostId)]);
    const reveal = role !== "guest" || REVEAL_STATUSES.includes(b.status);
    return {
      ...bookingFields(b),
      myRole: role,
      listing: listingCard(listing),
      address: reveal && listing ? { address: listing.address, city: listing.city, state: listing.state, zip: listing.zip } : null,
      checkInInstructions: reveal ? (listing?.checkInInstructions ?? null) : null,
      houseRules: listing?.houseRules ?? null,
      cancellationPolicy: listing?.cancellationPolicy ?? null,
      otherUser: publicUser(role === "guest" ? host : guest),
      guest: publicUser(guest),
      host: publicUser(host),
      actions: allowedActions(b, role),
    };
  },
});

async function listByGroup(
  ctx: QueryCtx,
  index: "by_guest_status" | "by_host_status",
  userId: Id<"users">,
  group: keyof typeof STATUS_GROUPS
) {
  const field = index === "by_guest_status" ? "guestId" : "hostId";
  const rows: Doc<"bookings">[] = [];
  for (const status of STATUS_GROUPS[group]) {
    const part = await ctx.db
      .query("bookings")
      .withIndex(index, (q) => q.eq(field as "guestId", userId).eq("status", status))
      .order("desc")
      .take(50);
    rows.push(...part);
  }
  if (group === "past") rows.sort((a, b) => b.checkIn - a.checkIn);
  else rows.sort((a, b) => a.checkIn - b.checkIn);
  return rows.slice(0, 100);
}

/** Guest's trips by group: upcoming (confirmed/active), pending (requested/offered/accepted), past. */
export const myTrips = query({
  args: { group: statusGroup },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await listByGroup(ctx, "by_guest_status", user._id, args.group);
    return await Promise.all(
      rows.map(async (b) => {
        const [listing, host] = await Promise.all([ctx.db.get(b.listingId), ctx.db.get(b.hostId)]);
        return { ...bookingFields(b), listing: listingCard(listing), host: publicUser(host), actions: allowedActions(b, "guest") };
      })
    );
  },
});

/** Host's reservations by group. */
export const hostReservations = query({
  args: { group: statusGroup },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await listByGroup(ctx, "by_host_status", user._id, args.group);
    return await Promise.all(
      rows.map(async (b) => {
        const [listing, guest] = await Promise.all([ctx.db.get(b.listingId), ctx.db.get(b.guestId)]);
        return { ...bookingFields(b), listing: listingCard(listing), guest: publicUser(guest), actions: allowedActions(b, "host") };
      })
    );
  },
});

export const hostPendingCount = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return 0;
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_host_status", (q) => q.eq("hostId", user._id).eq("status", "requested"))
      .take(100);
    const now = Date.now();
    return rows.filter((b) => !b.expiresAt || b.expiresAt > now).length;
  },
});

/** Public: unavailable date ranges for a listing (no booking details). */
export const bookedRanges = query({
  args: { listingId: v.id("listings") },
  handler: async (ctx, args) => {
    const listing = await ctx.db.get(args.listingId);
    if (!listing) return [];
    if (listing.status !== "active") {
      const viewer = await getCurrentUser(ctx);
      if (!viewer || (viewer._id !== listing.landlordId && viewer.role !== "admin")) return [];
    }
    const today = startOfUtcDay(Date.now());
    const horizon = today + 2 * 366 * DAY_MS;
    const blocks = await ctx.db
      .query("availabilityBlocks")
      .withIndex("by_listing_start", (q) => q.eq("listingId", args.listingId).lt("startDate", horizon))
      .order("desc")
      .take(300);
    return blocks
      .filter((b) => b.endDate > today)
      .map((b) => ({ start: b.startDate, end: b.endDate, type: b.type }))
      .sort((a, b) => a.start - b.start);
  },
});

// ---------------------------------------------------------------------------
// Crons (internal)
// ---------------------------------------------------------------------------

export const expireStale = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let expired = 0;
    for (const status of ["requested", "accepted", "offered"] as const) {
      const rows = await ctx.db
        .query("bookings")
        .withIndex("by_status_expires", (q) => q.eq("status", status).gt("expiresAt", 0).lte("expiresAt", now))
        .take(CRON_BATCH);
      for (const b of rows) {
        await setStatus(ctx, b, "expired");
        if (status === "requested") await recordHostResponse(ctx, b.hostId, false);
        const who = status === "requested" ? "the host did not respond" : "it was not confirmed";
        await systemMessage(ctx, b, b.hostId, `Booking for ${range(b)} expired because ${who} within 48 hours.`);
        for (const to of [b.guestId, b.hostId]) {
          await notify(ctx, to, { type: "booking_expired", title: "A booking request expired", body: range(b), link: bookingLink(b._id) });
        }
        expired++;
      }
    }
    return { expired };
  },
});

export const startStays = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_status_checkin", (q) => q.eq("status", "confirmed").lte("checkIn", now))
      .take(CRON_BATCH);
    for (const b of rows) {
      await setStatus(ctx, b, "active");
      await systemMessage(ctx, b, b.hostId, `Stay started (${range(b)}). Welcome!`);
      await notify(ctx, b.guestId, { type: "stay_started", title: "Your stay has started", body: range(b), link: bookingLink(b._id) });
      await notify(ctx, b.hostId, { type: "stay_started", title: "A guest's stay has started", body: range(b), link: bookingLink(b._id) });
    }
    return { started: rows.length };
  },
});

export const completeStays = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_status_checkout", (q) => q.eq("status", "active").lte("checkOut", now))
      .take(CRON_BATCH);
    for (const b of rows) {
      await setStatus(ctx, b, "completed", { reviewWindowEndsAt: now + REVIEW_WINDOW_MS });
      await systemMessage(ctx, b, b.hostId, `Stay completed (${range(b)}). You both have 14 days to leave a review.`);
      for (const [to, who] of [
        [b.guestId, "your host's place"],
        [b.hostId, "your guest"],
      ] as const) {
        await notify(ctx, to, {
          type: "review_requested",
          title: `How was it? Review ${who}`,
          body: "Reviews are revealed when both of you submit, or after 14 days.",
          link: bookingLink(b._id),
          email: {
            subject: "Your stay is complete: leave a review",
            paragraphs: [`Your stay ${range(b)} is complete.`, "Reviews stay hidden until both of you submit or 14 days pass."],
            ctaLabel: "Write a review",
          },
        });
      }
    }
    return { completed: rows.length };
  },
});

/**
 * Publishes reviews whose 14-day window has closed. reviewWindowEndsAt is set
 * at completion (~checkOut), so we scan completed bookings whose checkOut is
 * within a 3-day lookback of the window boundary; publishing is idempotent.
 */
export const publishExpiredReviewWindows = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const upper = now - REVIEW_WINDOW_MS + 2 * HOUR_MS;
    const lower = upper - 3 * DAY_MS;
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_status_checkout", (q) => q.eq("status", "completed").gte("checkOut", lower).lte("checkOut", upper))
      .take(500);
    let scheduled = 0;
    for (const b of rows) {
      if (!b.reviewWindowEndsAt || b.reviewWindowEndsAt > now) continue;
      if (!b.guestReviewed && !b.hostReviewed) continue;
      const [r, g] = await Promise.all([
        ctx.db.query("reviews").withIndex("by_booking", (q) => q.eq("bookingId", b._id)).first(),
        ctx.db.query("guestReviews").withIndex("by_booking", (q) => q.eq("bookingId", b._id)).first(),
      ]);
      if ((!r || r.published) && (!g || g.published)) continue;
      await ctx.scheduler.runAfter(0, internal.reviews.publishForBooking, { bookingId: b._id });
      scheduled++;
    }
    return { scheduled };
  },
});
