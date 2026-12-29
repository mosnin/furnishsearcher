/**
 * The public origin used in canonical URLs, the sitemap, robots and JSON-LD.
 * `NEXT_PUBLIC_SITE_URL` wins, then `NEXT_PUBLIC_APP_URL` (both in .env.example).
 */
export const SITE_NAME = "Getaway";
export const SITE_TITLE = "Getaway | Furnished Monthly Rentals Worldwide";
export const SITE_DESCRIPTION =
  "Find a furnished home for a month or longer. Search by neighborhood, style, and budget, then message owners directly with no traveler booking fees.";

type Env = Record<string, string | undefined>;

export function siteUrl(env: Env = process.env): string {
  const configured = env.NEXT_PUBLIC_SITE_URL || env.NEXT_PUBLIC_APP_URL;
  return (configured || "http://localhost:3000").replace(/\/+$/, "");
}

export function absoluteUrl(path: string, env: Env = process.env): string {
  return `${siteUrl(env)}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * JSON for a `<script type="application/ld+json">`. Escapes the characters that
 * could close the script element or break a JavaScript parse, so listing text
 * written by owners can never become markup (Next.js JSON-LD guide).
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Shortens text to `max` characters on a word boundary, with an ellipsis. */
export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
