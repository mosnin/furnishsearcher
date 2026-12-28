/**
 * iCal export (area B). A listing's booked and blocked dates as an RFC 5545
 * calendar that Airbnb, Vrbo and calendar apps can subscribe to. The feed is
 * reached by a per-listing secret token; only its SHA-256 hash is stored.
 */
export const EXPORT_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const DAY = 86_400_000;

/** 32 random bytes, base64url without padding (43 characters). */
export function newExportToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashExportToken(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** The token from `/ical/<token>.ics`, or null. */
export function exportTokenFromPath(pathname: string) {
  const match = /^\/ical\/([^/]+)\.ics$/.exec(pathname);
  return match && EXPORT_TOKEN.test(match[1]) ? match[1] : null;
}

const icsDate = (ms: number) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");
const icsStamp = (ms: number) =>
  new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/** RFC 5545 TEXT escaping. */
const icsText = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const utf8 = new TextEncoder();
/**
 * Folds content lines at 75 octets (RFC 5545 3.1). Listing titles can hold
 * any Unicode, so this counts UTF-8 bytes and never splits a code point; a
 * continuation line's leading space counts toward its 75.
 */
export function fold(line: string) {
  const parts: string[] = [];
  let current = "",
    octets = 0;
  for (const char of line) {
    const size = utf8.encode(char).length;
    if (octets + size > 75) {
      parts.push(current);
      current = " ";
      octets = 1;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join("\r\n");
}

export type ExportEvent = {
  id: string;
  startDate: number;
  endDate: number;
  kind: "booked" | "blocked";
};

/**
 * All-day events with an exclusive DTEND, matching how stays are stored
 * (checkout day is free). Summaries carry no guest details.
 */
export function buildIcs(input: {
  calendarName: string;
  events: ExportEvent[];
  now: number;
}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Getaway//Host calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(Array.from(input.calendarName).slice(0, 120).join(""))}`,
  ];
  for (const event of input.events) {
    if (event.endDate <= event.startDate) continue;
    const end = Math.max(event.endDate, event.startDate + DAY);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.id}@globe`,
      `DTSTAMP:${icsStamp(input.now)}`,
      `DTSTART;VALUE=DATE:${icsDate(event.startDate)}`,
      `DTEND;VALUE=DATE:${icsDate(end)}`,
      `SUMMARY:${event.kind === "booked" ? "Reserved" : "Not available"}`,
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
