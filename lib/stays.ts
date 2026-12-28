import { userError } from "../convex/lib/errors";
export const DAY = 86_400_000;

export function validateStay(start: number, end: number, minimumDays = 30) {
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start % DAY !== 0 ||
    end % DAY !== 0 ||
    end <= start
  ) {
    throw userError("Choose valid move-in and move-out dates.");
  }
  if ((end - start) / DAY < minimumDays) {
    throw userError(
      `This property requires a stay of at least ${minimumDays} days.`,
    );
  }
}

export function overlaps(a: number, b: number, c: number, d: number) {
  // Checkout is exclusive: back-to-back stays do not overlap.
  return a < d && c < b;
}

export function isAvailable(
  listing: {
    availableFrom: number;
    minStay: number;
    calendarSyncThrough?: number;
  },
  blocks: { startDate: number; endDate: number }[],
  start: number,
  end: number,
) {
  return (
    (listing.calendarSyncThrough === undefined ||
      end <= listing.calendarSyncThrough) &&
    start >= listing.availableFrom &&
    end - start >= Math.max(1, listing.minStay) * 30 * DAY &&
    !blocks.some((block) =>
      overlaps(start, end, block.startDate, block.endDate),
    )
  );
}

export function searchDateRange(value: string, now = new Date()) {
  if (!value || value === "flexible") return {};
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  let start: number;
  if (value === "this-month") start = today;
  else if (value === "next-month")
    start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  else if (/^\d{4}-\d{2}(-\d{2})?$/.test(value))
    start = Date.parse(value.length === 7 ? `${value}-01` : value);
  else return {};
  if (!Number.isFinite(start)) return {};
  if (
    /^\d{4}-\d{2}(-\d{2})?$/.test(value) &&
    new Date(start).toISOString().slice(0, 10) !==
      (value.length === 7 ? `${value}-01` : value)
  )
    return {};
  return { moveIn: start, moveOut: start + 30 * DAY };
}

// ---------------------------------------------------------------------------
// Booking lifecycle helpers (area B). Pure and shared by Convex and the UI.

/** A traveler's request waits this long for the owner before it expires. */
export const REQUEST_TTL = 2 * DAY;
/** A host's special offer waits this long for the traveler before it expires. */
export const OFFER_TTL = 2 * DAY;

/**
 * When a request or offer created at `now` for a stay starting `moveIn` stops
 * being answerable: after the TTL, or once move-in day has passed (an owner
 * cannot accept a past move-in), whichever comes first.
 */
export function answerBy(now: number, moveIn: number, ttl: number) {
  return Math.min(now + ttl, moveIn + DAY);
}

type Answerable = { status: string; expiresAt?: number };
/** True when an open request or offer is past its answer-by time. */
export function isPastAnswerBy(i: Answerable, now = Date.now()) {
  return (
    (i.status === "pending" || i.status === "offered") &&
    i.expiresAt !== undefined &&
    i.expiresAt <= now
  );
}

export type StayPhase = "upcoming" | "in_stay" | "completed";
/**
 * Derived phase of a confirmed stay (never stored). Dates are UTC midnights;
 * checkout is exclusive, so the stay is complete on its checkout day.
 */
export function stayPhase(
  i: { status: string; moveIn: number; moveOut: number },
  now = Date.now(),
): StayPhase | null {
  if (i.status !== "accepted") return null;
  const day = Math.floor(now / DAY) * DAY;
  if (day < i.moveIn) return "upcoming";
  if (day < i.moveOut) return "in_stay";
  return "completed";
}

export type StayFee = {
  name: string;
  amount: number;
  refundable: boolean;
  frequency: "once" | "monthly";
};
export type StayEstimate = {
  days: number;
  months: number;
  monthlyRateCents: number;
  rentCents: number;
  fees: {
    name: string;
    cents: number;
    refundable: boolean;
    frequency: "once" | "monthly";
  }[];
  totalCents: number;
  refundableCents: number;
};
/**
 * Display-only estimate for a stay: rent prorated by 30-day months plus the
 * listing's stated fees (monthly fees prorated the same way). Getaway does not
 * take payment; the owner and traveler agree the real amount directly.
 */
export function stayEstimate(input: {
  monthlyRateCents: number;
  moveIn: number;
  moveOut: number;
  fees?: StayFee[];
}): StayEstimate | null {
  const days = (input.moveOut - input.moveIn) / DAY;
  if (
    !Number.isSafeInteger(input.monthlyRateCents) ||
    input.monthlyRateCents <= 0 ||
    !Number.isInteger(days) ||
    days <= 0
  )
    return null;
  const months = days / 30;
  // Prorated rent is an estimate: whole dollars read as one.
  const rentCents = Math.round((input.monthlyRateCents * months) / 100) * 100;
  const fees = (input.fees ?? []).map((fee) => {
    const base = Math.round(fee.amount * 100);
    return {
      name: fee.name,
      refundable: fee.refundable,
      frequency: fee.frequency,
      cents: fee.frequency === "monthly" ? Math.round(base * months) : base,
    };
  });
  const feeCents = fees.reduce((sum, fee) => sum + fee.cents, 0);
  return {
    days,
    months,
    monthlyRateCents: input.monthlyRateCents,
    rentCents,
    fees,
    totalCents: rentCents + feeCents,
    refundableCents: fees
      .filter((fee) => fee.refundable)
      .reduce((sum, fee) => sum + fee.cents, 0),
  };
}

/** "$2,100" or "$2,100.50". */
export function formatCents(cents: number) {
  const dollars = cents / 100;
  return dollars.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

/** "Mar 1, 2027" in UTC, the calendar the stay dates are stored in. */
export function stayDate(value: number) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function stayRange(moveIn: number, moveOut: number) {
  return `${stayDate(moveIn)} – ${stayDate(moveOut)}`;
}

export type InquiryStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "withdrawn"
  | "cancelled"
  | "offered"
  | "expired";
/** Statuses that no longer hold or ask for dates. */
export const CLOSED_STATUSES: readonly InquiryStatus[] = [
  "declined",
  "withdrawn",
  "cancelled",
  "expired",
];
/** The viewer matters only while a request or offer waits for an answer. */
export function statusLabel(
  status: InquiryStatus,
  origin?: "offer",
  viewer: "owner" | "traveler" = "traveler",
) {
  switch (status) {
    case "pending":
      return viewer === "owner" ? "Needs your answer" : "Awaiting owner";
    case "offered":
      return viewer === "owner" ? "Offer sent" : "Special offer";
    case "accepted":
      return "Confirmed";
    case "declined":
      return origin === "offer" ? "Offer declined" : "Declined";
    case "withdrawn":
      return origin === "offer" ? "Offer withdrawn" : "Withdrawn";
    case "cancelled":
      return "Cancelled";
    case "expired":
      return origin === "offer" ? "Offer expired" : "Expired";
  }
}
export function statusTone(
  status: InquiryStatus,
): "neutral" | "positive" | "caution" | "critical" {
  if (status === "accepted") return "positive";
  if (status === "pending" || status === "offered") return "caution";
  if (status === "cancelled") return "critical";
  return "neutral";
}

export type BookingEventAction =
  | "inquiry_created"
  | "rental_tool_requested"
  | "rental_tool_received"
  | "rental_tool_owner_update"
  | "document_shared"
  | "document_received"
  | "document_unshared"
  | "confirmed"
  | "declined"
  | "withdrawn"
  | "change_requested"
  | "change_declined"
  | "change_withdrawn"
  | "dates_changed"
  | "cancelled"
  | "calendar_repaired"
  | "offer_sent"
  | "offer_accepted"
  | "offer_declined"
  | "expired";
/**
 * One sentence-case headline per booking event, written for the person the
 * event is addressed to. Used for in-app notifications, email subjects and the
 * booking history.
 */
export function bookingEventTitle(
  action: BookingEventAction,
  origin?: "offer",
) {
  switch (action) {
    case "inquiry_created":
      return "New stay request";
    case "offer_sent":
      return "You received a special offer";
    case "offer_accepted":
      return "Your special offer was accepted";
    case "offer_declined":
      return "Your special offer was declined";
    case "confirmed":
      return "Your stay is confirmed";
    case "declined":
      return "Your stay request was declined";
    case "withdrawn":
      return origin === "offer"
        ? "A special offer was withdrawn"
        : "A stay request was withdrawn";
    case "expired":
      return origin === "offer"
        ? "Your special offer expired"
        : "Your stay request expired";
    case "change_requested":
      return "A change to your stay was requested";
    case "change_declined":
      return "Your change request was declined";
    case "change_withdrawn":
      return "A change request was withdrawn";
    case "dates_changed":
      return "Your stay dates changed";
    case "cancelled":
      return "Your stay was cancelled";
    case "calendar_repaired":
      return "Your stay calendar was repaired";
    case "rental_tool_requested":
      return "A rental setup step was requested";
    case "rental_tool_received":
      return "A rental setup step was completed";
    case "rental_tool_owner_update":
      return "A rental setup step was updated";
    case "document_shared":
      return "A document was shared with you";
    case "document_received":
      return "A document was received";
    case "document_unshared":
      return "A document is no longer shared";
  }
}

/** The same events written for the person who took the action. */
export function bookingEventActorTitle(
  action: BookingEventAction,
  origin?: "offer",
) {
  switch (action) {
    case "inquiry_created":
      return "You sent a stay request";
    case "offer_sent":
      return "You sent a special offer";
    case "offer_accepted":
      return "You accepted the special offer";
    case "offer_declined":
      return "You declined the special offer";
    case "confirmed":
      return "You confirmed this stay";
    case "declined":
      return "You declined this stay request";
    case "withdrawn":
      return origin === "offer"
        ? "You withdrew the special offer"
        : "You withdrew your stay request";
    case "expired":
      return origin === "offer"
        ? "The special offer expired before you answered"
        : "The stay request expired before you answered";
    case "change_requested":
      return "You requested a change";
    case "change_declined":
      return "You declined a change request";
    case "change_withdrawn":
      return "You withdrew your change request";
    case "dates_changed":
      return "You changed the stay dates";
    case "cancelled":
      return "You cancelled the stay";
    case "calendar_repaired":
      return "You repaired the calendar entry";
    case "rental_tool_requested":
      return "You requested a rental setup step";
    case "rental_tool_received":
      return "You completed a rental setup step";
    case "rental_tool_owner_update":
      return "You updated a rental setup step";
    case "document_shared":
      return "You shared a document";
    case "document_received":
      return "You uploaded a document";
    case "document_unshared":
      return "You stopped sharing a document";
  }
}

/**
 * Starting move-in and checkout for the offer form. Uses the defaults (for
 * example the traveler's requested dates) when they are still bookable;
 * otherwise a stay one week out for 90 days. Days are UTC midnights.
 */
export function offerStartDates(
  defaults: { moveIn?: number; moveOut?: number },
  today: number,
): { moveIn: number; moveOut: number } {
  if (
    defaults.moveIn !== undefined &&
    defaults.moveIn >= today &&
    (defaults.moveOut === undefined || defaults.moveOut > defaults.moveIn)
  )
    return {
      moveIn: defaults.moveIn,
      moveOut: defaults.moveOut ?? defaults.moveIn + 90 * DAY,
    };
  const moveIn = today + 7 * DAY;
  return { moveIn, moveOut: moveIn + 90 * DAY };
}

type ThreadInquiry = {
  status: string;
  moveIn: number;
  moveOut: number;
  occupants: number;
  pets: boolean;
  origin?: "offer";
};

/**
 * The traveler's stay request in this thread that an offer would answer: the
 * newest open request, else the newest one that did not become a stay (its
 * dates are still what the traveler asked for). Offers the owner sent are not
 * requests, and accepted or confirmed dates are already reserved.
 * `inquiries` is newest first.
 */
export function travelerRequest<T extends ThreadInquiry>(
  inquiries: readonly T[],
): T | undefined {
  const requests = inquiries.filter((i) => i.origin !== "offer");
  return (
    requests.find((i) => i.status === "pending") ??
    requests.find((i) => i.status !== "accepted" && i.status !== "confirmed")
  );
}
