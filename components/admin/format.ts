import { format, formatDistanceStrict } from "date-fns";

/** Timestamp (event time) in the viewer's local zone, e.g. "Dec 18, 2026, 3:04 PM". */
export function formatDateTime(ms: number): string {
  return format(ms, "MMM d, yyyy, h:mm a");
}

/** Short local date for event timestamps (created, joined). */
export function formatShortDate(ms: number): string {
  return format(ms, "MMM d, yyyy");
}

/**
 * Calendar date stored as UTC midnight ms (check-in/out, availableFrom).
 * Formats in UTC so it never shifts a day in western time zones.
 */
export function formatUtcDate(ms: number): string {
  const d = new Date(ms);
  return format(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), "MMM d, yyyy");
}

export function formatRelative(ms: number, now = Date.now()): string {
  if (Math.abs(now - ms) < 60_000) return "just now";
  return ms > now ? `in ${formatDistanceStrict(ms, now)}` : `${formatDistanceStrict(ms, now)} ago`;
}

export function formatMoney(n: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

/** Count from a capped backend scan: "200+" when the cap was hit. */
export function formatCount(c: { count: number; capped: boolean } | number | undefined): string {
  if (c === undefined) return "–";
  if (typeof c === "number") return c.toLocaleString("en-US");
  return `${c.count.toLocaleString("en-US")}${c.capped ? "+" : ""}`;
}

/** Sum capped counts; the result is capped if any part was. */
export function sumCounts(parts: ({ count: number; capped: boolean } | undefined)[]) {
  return parts.reduce<{ count: number; capped: boolean }>(
    (acc, p) => (p ? { count: acc.count + p.count, capped: acc.capped || p.capped } : acc),
    { count: 0, capped: false }
  );
}

/** CSV with formula-injection guard (cells starting with = + - @ are prefixed). */
export function toCsv(columns: readonly string[], rows: Record<string, string | number>[]): string {
  const cell = (v: string | number | undefined) => {
    let s = v === undefined || v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.map(cell).join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\r\n");
}

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob(["\ufeff", text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Readable labels for the audit action codes written by convex/*.ts; unknown codes fall back to "Listing foo". */
const ACTION_LABELS: Record<string, string> = {
  "listing.approve": "Approved listing",
  "listing.reject": "Rejected listing",
  "listing.deactivate": "Deactivated listing",
  "listing.delete": "Deleted listing",
  "listing.admin_edit": "Edited listing (admin)",
  "user.set_role": "Changed role",
  "user.set_own_role": "Chose own role",
  "user.suspend": "Suspended user",
  "user.unsuspend": "Unsuspended user",
  "user.set_verification": "Changed verification",
  "user.promote_admin_bootstrap": "Promoted to admin (bootstrap)",
  "review.hide": "Hid review",
  "review.unhide": "Restored review",
  "report.resolved": "Resolved report",
  "report.dismissed": "Dismissed report",
  "waitlist.invite": "Sent waitlist invite",
  "inbound.handled": "Marked inbound handled",
  "booking.cancel": "Cancelled booking",
  "file.delete": "Deleted file",
};

export function auditActionLabel(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const s = action.replace(/[._]/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Where an audit target can be opened in the app, if anywhere. */
export function auditTargetHref(table: string, id: string): string | null {
  switch (table) {
    case "listings":
      return `/listings/${id}`;
    case "bookings":
      return `/dashboard/bookings/${id}`;
    default:
      return null;
  }
}
