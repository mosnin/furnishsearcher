/**
 * Display helpers for in-app notifications (area D). Pure functions, shared by
 * the bell and the notifications page, so they stay testable without a browser.
 */

/** Text for the unread badge. The server caps its count at 100. */
export function badgeLabel(count: number) {
  if (count <= 0) return "";
  return count > 99 ? "99+" : String(count);
}

/** Accessible name for the bell, which states the real unread count. */
export function bellLabel(count: number | undefined) {
  if (!count) return "Notifications";
  return `Notifications, ${count > 99 ? "more than 99" : count} unread`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Just now", "5 min ago", "3 h ago", "Yesterday", "4 days ago", then a date. */
export function relativeTime(at: number, now = Date.now()) {
  const age = Math.max(0, now - at);
  if (age < MINUTE) return "Just now";
  if (age < HOUR) return `${Math.floor(age / MINUTE)} min ago`;
  if (age < DAY) return `${Math.floor(age / HOUR)} h ago`;
  if (age < 2 * DAY) return "Yesterday";
  if (age < 7 * DAY) return `${Math.floor(age / DAY)} days ago`;
  const date = new Date(at);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export type NotificationTone =
  | "message"
  | "stay"
  | "listing"
  | "review"
  | "support"
  | "request"
  | "general";

/**
 * Maps a notification `kind` (written by each area through `notify()`) to one
 * of a few icon groups. Unknown kinds fall back to "general", so a new kind
 * never breaks the list.
 */
export function notificationTone(kind: string): NotificationTone {
  const k = kind.toLowerCase();
  if (k.startsWith("message") || k.startsWith("conversation")) return "message";
  if (/^(booking|inquiry|offer|stay)/.test(k)) return "stay";
  if (k.startsWith("listing") || k.startsWith("video")) return "listing";
  if (k.startsWith("review")) return "review";
  if (k.startsWith("support") || k.startsWith("report")) return "support";
  if (k.startsWith("housing") || k.startsWith("lead")) return "request";
  return "general";
}
