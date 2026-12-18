/**
 * UTC-day helpers. Every booking/availability date is stored as UTC midnight
 * (Date.UTC). Display goes through `toDisplayDate`, which builds a local Date
 * with the same Y/M/D, so date-fns formatting never shifts a day.
 */
import { format } from "date-fns";

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface DayRange {
  /** Inclusive UTC midnight. */
  start: number;
  /** Exclusive UTC midnight. */
  end: number;
}

export const startOfUtcDay = (ms: number) => Math.floor(ms / DAY_MS) * DAY_MS;

/** Earliest bookable day: the later of the guest's local date and the UTC date (the server checks UTC). */
export function todayUtc(now = new Date()) {
  const local = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(local, startOfUtcDay(now.getTime()));
}

/**
 * Today's UTC day for rendering. Unlike `todayUtc` it does not depend on the
 * viewer's time zone, so server and client agree during hydration.
 */
export const renderTodayUtc = () => startOfUtcDay(Date.now());

export const toDisplayDate = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

export const formatUtc = (ms: number, pattern = "MMM d, yyyy") => format(toDisplayDate(ms), pattern);

export const monthStartUtc = (ms: number) => {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
};

export function addMonthsUtc(ms: number, n: number) {
  const d = new Date(ms);
  const target = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1);
  const t = new Date(target);
  const lastDay = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d.getUTCDate(), lastDay));
}

export const nightsBetween = (a: number, b: number) => Math.round((b - a) / DAY_MS);

/** Calendar months between two UTC days (fractional remainder /30), mirroring the server's rule. */
export function stayMonths(checkIn: number, checkOut: number) {
  const a = new Date(checkIn);
  const b = new Date(checkOut);
  const whole = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  const anchor = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + whole, a.getUTCDate());
  if (anchor > checkOut) {
    const prev = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + whole - 1, a.getUTCDate());
    return whole - 1 + (checkOut - prev) / DAY_MS / 30;
  }
  return whole + (checkOut - anchor) / DAY_MS / 30;
}

export const rangesOverlap = (a: DayRange, b: DayRange) => a.start < b.end && a.end > b.start;

export function isBlocked(day: number, blocked: readonly DayRange[]) {
  return blocked.some((r) => day >= r.start && day < r.end);
}

/** First blocked day strictly after `from`, or null. Check-out may land on it (it is exclusive). */
export function nextBlockedStart(from: number, blocked: readonly DayRange[]) {
  let best: number | null = null;
  for (const r of blocked) if (r.start > from && (best === null || r.start < best)) best = r.start;
  return best;
}

/** Rent prorated by nights/30, plus cleaning fee; deposit is separate (refundable). Matches bookings.request. */
export function estimateStay(monthlyRate: number, checkIn: number, checkOut: number, cleaningFee = 0) {
  const nights = nightsBetween(checkIn, checkOut);
  const rent = Math.round(monthlyRate * (nights / 30));
  return { nights, rent, cleaningFee, total: rent + cleaningFee };
}
