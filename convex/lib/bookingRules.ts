import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

/**
 * Pure booking rules + small shared validation helpers (ADR-004).
 * Dates are UTC-midnight epoch ms; ranges are half-open [checkIn, checkOut).
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const HOUR_MS = 60 * 60 * 1000;
export const OFFER_TTL_MS = 48 * HOUR_MS;
export const REVIEW_WINDOW_MS = 14 * DAY_MS;
/** Longest stay we accept regardless of listing.maxStay (sanity bound). */
export const MAX_STAY_DAYS = 3 * 366;
/** How far ahead a stay may start. */
export const MAX_LEAD_DAYS = 2 * 366;

export type BookingStatus = Doc<"bookings">["status"];
export type BookingAction = "accept" | "decline" | "cancel" | "confirm" | "withdraw" | "review";

/** Statuses that hold the dates (conflict for new bookings). */
export const BLOCKING_STATUSES: BookingStatus[] = ["confirmed", "active"];
/** Statuses that are waiting for someone to respond (expire after expiresAt). */
export const PENDING_STATUSES: BookingStatus[] = ["requested", "accepted", "offered"];
/** Statuses that reveal the address + check-in instructions to the guest. */
export const REVEAL_STATUSES: BookingStatus[] = ["confirmed", "active", "completed"];

export const STATUS_GROUPS = {
  pending: ["requested", "offered", "accepted"] as BookingStatus[],
  upcoming: ["confirmed", "active"] as BookingStatus[],
  past: ["completed", "declined", "withdrawn", "cancelled", "expired"] as BookingStatus[],
};
export type StatusGroup = keyof typeof STATUS_GROUPS;

export function startOfUtcDay(ms: number) {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

export function isUtcMidnight(ms: number) {
  return Number.isFinite(ms) && ms % DAY_MS === 0;
}

export function nightsBetween(checkIn: number, checkOut: number) {
  return Math.round((checkOut - checkIn) / DAY_MS);
}

/** Calendar months between two UTC dates, fractional days counted as /30. */
export function stayMonths(checkIn: number, checkOut: number) {
  const a = new Date(checkIn);
  const b = new Date(checkOut);
  const whole = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  const anchor = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + whole, a.getUTCDate());
  // anchor may overshoot when day-of-month is larger than the target month length
  if (anchor > checkOut) {
    const prev = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + whole - 1, a.getUTCDate());
    return whole - 1 + (checkOut - prev) / DAY_MS / 30;
  }
  return whole + (checkOut - anchor) / DAY_MS / 30;
}

export function totalEstimate(monthlyRate: number, checkIn: number, checkOut: number, cleaningFee?: number) {
  return Math.round(monthlyRate * (nightsBetween(checkIn, checkOut) / 30)) + (cleaningFee ?? 0);
}

export function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && aEnd > bStart;
}

/** Validates dates against the clock and the listing's stay terms. Throws a user-facing error. */
export function validateStay(
  listing: Doc<"listings">,
  s: { checkIn: number; checkOut: number; guests: number; pets: boolean },
  now = Date.now(),
  opts: { enforceStayLength?: boolean } = {}
) {
  const enforceStayLength = opts.enforceStayLength ?? true;
  if (!isUtcMidnight(s.checkIn) || !isUtcMidnight(s.checkOut)) throw new Error("Dates must be whole days (UTC midnight).");
  const today = startOfUtcDay(now);
  if (s.checkIn < today) throw new Error("Check-in cannot be in the past.");
  if (s.checkIn > today + MAX_LEAD_DAYS * DAY_MS) throw new Error("Check-in is too far in the future.");
  if (s.checkIn < startOfUtcDay(listing.availableFrom)) throw new Error("This place is not available that early.");
  if (s.checkOut <= s.checkIn) throw new Error("Check-out must be after check-in.");
  if (nightsBetween(s.checkIn, s.checkOut) > MAX_STAY_DAYS) throw new Error("Stay is too long.");
  const months = stayMonths(s.checkIn, s.checkOut);
  const eps = 1e-6;
  if (enforceStayLength && listing.minStay > 0 && months + eps < listing.minStay) {
    throw new Error(`Minimum stay is ${listing.minStay} month${listing.minStay === 1 ? "" : "s"}.`);
  }
  if (enforceStayLength && listing.maxStay && months - eps > listing.maxStay) {
    throw new Error(`Maximum stay is ${listing.maxStay} month${listing.maxStay === 1 ? "" : "s"}.`);
  }
  if (!Number.isInteger(s.guests) || s.guests < 1 || s.guests > 20) throw new Error("Guests must be between 1 and 20.");
  if (listing.maxGuests && s.guests > listing.maxGuests) throw new Error(`This place hosts up to ${listing.maxGuests} guests.`);
  if (s.pets && !listing.petFriendly) throw new Error("This place does not allow pets.");
}

/**
 * Returns a human-readable conflict reason, or null when the range is free.
 * Checks availabilityBlocks (any type) and confirmed/active bookings. Bounded reads.
 */
export async function findConflict(
  ctx: QueryCtx | MutationCtx,
  listingId: Id<"listings">,
  checkIn: number,
  checkOut: number,
  ignoreBookingId?: Id<"bookings">
): Promise<string | null> {
  const blocks = await ctx.db
    .query("availabilityBlocks")
    .withIndex("by_listing_start", (q) => q.eq("listingId", listingId).lt("startDate", checkOut))
    .order("desc")
    .take(500);
  for (const b of blocks) {
    if (ignoreBookingId && b.bookingId === ignoreBookingId) continue;
    if (rangesOverlap(checkIn, checkOut, b.startDate, b.endDate)) {
      return b.type === "booked" ? "Those dates are already booked." : "The host has blocked those dates.";
    }
  }
  for (const status of BLOCKING_STATUSES) {
    const rows = await ctx.db
      .query("bookings")
      .withIndex("by_listing_status", (q) => q.eq("listingId", listingId).eq("status", status))
      .take(500);
    for (const b of rows) {
      if (b._id === ignoreBookingId) continue;
      if (rangesOverlap(checkIn, checkOut, b.checkIn, b.checkOut)) return "Those dates are already booked.";
    }
  }
  return null;
}

/** Server-side list of actions the caller may take on a booking. */
export function allowedActions(
  booking: Doc<"bookings">,
  role: "guest" | "host" | "admin",
  now = Date.now()
): BookingAction[] {
  const out: BookingAction[] = [];
  const s = booking.status;
  const live = !booking.expiresAt || booking.expiresAt > now;
  if (role === "host") {
    if (s === "requested" && live) out.push("accept", "decline");
    if (s === "offered" || s === "accepted" || s === "confirmed") out.push("cancel");
  }
  if (role === "guest") {
    if ((s === "accepted" || s === "offered") && live) out.push("confirm");
    if (s === "requested") out.push("withdraw");
    if (s === "offered" || s === "accepted" || s === "confirmed") out.push("cancel");
  }
  if (role === "admin" && (s === "offered" || s === "accepted" || s === "confirmed")) out.push("cancel");
  if (
    s === "completed" &&
    booking.reviewWindowEndsAt &&
    booking.reviewWindowEndsAt > now &&
    ((role === "guest" && !booking.guestReviewed) || (role === "host" && !booking.hostReviewed))
  ) {
    out.push("review");
  }
  return out;
}

/** Trim + length-check a required string. */
export function cleanText(value: string, field: string, max: number, min = 1): string {
  const t = value.trim();
  if (t.length < min) throw new Error(min <= 1 ? `${field} cannot be empty.` : `${field} must be at least ${min} characters.`);
  if (t.length > max) throw new Error(`${field} must be at most ${max} characters.`);
  return t;
}

/** Trim + length-check an optional string; empty becomes undefined. */
export function cleanOptional(value: string | undefined, field: string, max: number): string | undefined {
  if (value === undefined) return undefined;
  const t = value.trim();
  if (!t) return undefined;
  if (t.length > max) throw new Error(`${field} must be at most ${max} characters.`);
  return t;
}

export function fmtDate(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Public listing card projection (no address, no check-in instructions). */
export function listingCard(listing: Doc<"listings"> | null) {
  if (!listing) return null;
  return {
    _id: listing._id,
    title: listing.title,
    city: listing.city,
    state: listing.state,
    photo: listing.photos[0] ?? null,
    price: listing.price,
    propertyType: listing.propertyType,
    status: listing.status,
    ratingAvg: listing.ratingAvg,
    ratingCount: listing.ratingCount,
  };
}

export const bookingLink = (id: Id<"bookings">) => `/dashboard/bookings/${id}`;
export const conversationLink = (id: Id<"conversations">) => `/dashboard/messages?conv=${id}`;

/** Public review visibility: legacy rows (published undefined) are visible; admin-hidden never. */
export function reviewVisible(r: { published?: boolean; hidden?: boolean }) {
  return r.published !== false && r.hidden !== true;
}

/** Recompute listings.ratingAvg / ratingCount from visible reviews (bounded). */
export async function recomputeListingRating(ctx: MutationCtx, listingId: Id<"listings">) {
  const listing = await ctx.db.get(listingId);
  if (!listing) return;
  const rows = await ctx.db
    .query("reviews")
    .withIndex("by_listing", (q) => q.eq("listingId", listingId))
    .take(2000);
  const visible = rows.filter(reviewVisible);
  const count = visible.length;
  const avg = count ? Math.round((visible.reduce((s, r) => s + r.rating, 0) / count) * 100) / 100 : undefined;
  await ctx.db.patch(listingId, { ratingAvg: avg, ratingCount: count });
}

export function validateRating(n: number | undefined, field: string) {
  if (n === undefined) return undefined;
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new Error(`${field} must be a whole number from 1 to 5.`);
  return n;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Lowercase + trim + format check. Throws a user-facing error. */
export function normalizeEmail(raw: string) {
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) throw new Error("Please enter a valid email address.");
  return email;
}
