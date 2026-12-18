import { format, formatDistanceToNowStrict, isSameDay, isToday, isYesterday } from "date-fns";
import type { BookingStatus } from "./types";

/**
 * Booking dates are stored as UTC-midnight epoch ms (Date.UTC). Formatting them with
 * local-time date-fns would shift them a day west of UTC, so we rebuild a local Date
 * with the same calendar Y/M/D before formatting.
 */
export const DAY_MS = 86_400_000;

export function utcCalendarDate(ms: number): Date {
  const d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function fmtDay(ms: number, pattern = "MMM d, yyyy") {
  return format(utcCalendarDate(ms), pattern);
}

/** "Jan 5 – Mar 4, 2027" or "Dec 20, 2026 – Feb 1, 2027". */
export function fmtRange(checkIn: number, checkOut: number) {
  const a = utcCalendarDate(checkIn);
  const b = utcCalendarDate(checkOut);
  if (a.getFullYear() === b.getFullYear()) return `${format(a, "MMM d")} – ${format(b, "MMM d, yyyy")}`;
  return `${format(a, "MMM d, yyyy")} – ${format(b, "MMM d, yyyy")}`;
}

export function nightsBetween(checkIn: number, checkOut: number) {
  return Math.max(0, Math.round((checkOut - checkIn) / DAY_MS));
}

/** "92 nights · about 3 months" */
export function stayLength(checkIn: number, checkOut: number) {
  const n = nightsBetween(checkIn, checkOut);
  const months = Math.round((n / 30) * 10) / 10;
  const m = months >= 1 ? ` · about ${months % 1 === 0 ? months.toFixed(0) : months} month${months === 1 ? "" : "s"}` : "";
  return `${n} night${n === 1 ? "" : "s"}${m}`;
}

/** "YYYY-MM-DD" from an <input type="date"> to UTC midnight ms. */
export function dateInputToUtc(value: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function utcToDateInput(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Today's local calendar date as UTC midnight ms (what the user means by "today"). */
export function todayUtc() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const money = (n: number) => usd.format(Math.round(n));

/** Chat-style timestamp for real instants (local time). */
export function fmtMessageTime(ms: number) {
  return format(ms, "h:mm a");
}

export function fmtListTime(ms: number, now = Date.now()) {
  if (isToday(ms)) return format(ms, "h:mm a");
  if (isYesterday(ms)) return "Yesterday";
  if (now - ms < 6 * DAY_MS) return format(ms, "EEE");
  if (new Date(ms).getFullYear() === new Date(now).getFullYear()) return format(ms, "MMM d");
  return format(ms, "M/d/yy");
}

export function fmtDayHeading(ms: number) {
  if (isToday(ms)) return "Today";
  if (isYesterday(ms)) return "Yesterday";
  if (new Date(ms).getFullYear() === new Date().getFullYear()) return format(ms, "EEEE, MMMM d");
  return format(ms, "MMMM d, yyyy");
}

export const sameDay = (a: number, b: number) => isSameDay(a, b);

export function fmtAgo(ms: number) {
  return formatDistanceToNowStrict(ms, { addSuffix: true });
}

/** "Expires in 1d 4h" / "Expires in 37m" / "Expired". */
export function fmtExpiresIn(expiresAt: number, now = Date.now()) {
  const ms = expiresAt - now;
  if (ms <= 0) return "Expired";
  const mins = Math.floor(ms / 60_000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `Expires in ${d}d ${h}h`;
  if (h > 0) return `Expires in ${h}h ${m}m`;
  return `Expires in ${Math.max(1, m)}m`;
}

export type StatusTone = "info" | "success" | "warning" | "danger" | "muted" | "primary";

export const STATUS_META: Record<BookingStatus, { label: string; tone: StatusTone }> = {
  requested: { label: "Requested", tone: "warning" },
  offered: { label: "Special offer", tone: "info" },
  accepted: { label: "Pre-approved", tone: "info" },
  confirmed: { label: "Confirmed", tone: "success" },
  active: { label: "Staying now", tone: "primary" },
  completed: { label: "Completed", tone: "muted" },
  declined: { label: "Declined", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "muted" },
  cancelled: { label: "Cancelled", tone: "danger" },
  expired: { label: "Expired", tone: "muted" },
};

/** One-line "what happens next" for each side. */
export function nextStep(status: BookingStatus, role: "guest" | "host" | "admin"): string | null {
  const guest = role === "guest";
  switch (status) {
    case "requested":
      return guest ? "Waiting for the host to respond." : "Accept or decline before the request expires.";
    case "offered":
      return guest ? "Review the host's offer and confirm to reserve." : "Waiting for the guest to confirm your offer.";
    case "accepted":
      return guest ? "The host pre-approved you. Confirm to reserve these dates." : "Waiting for the guest to confirm.";
    case "confirmed":
      return guest ? "You're booked. Check-in details are below." : "Dates are reserved on your calendar.";
    case "active":
      return guest ? "Enjoy your stay. Message your host any time." : "Your guest is staying now.";
    case "completed":
      return "Stay complete.";
    default:
      return null;
  }
}
