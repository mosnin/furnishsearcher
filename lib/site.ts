/**
 * Single source of truth for brand and company identity.
 * Change the brand here (or via env) and every page, email and legal
 * document follows. See docs/LAUNCH_CHECKLIST.md "Brand" before launch.
 */
// Each NEXT_PUBLIC_* value must be read with a literal `process.env.X`
// so Next inlines it into client bundles. Dynamic lookups are not inlined.
const or = (value: string | undefined, fallback: string) => value || fallback;

export const SITE = {
  name: or(process.env.NEXT_PUBLIC_SITE_NAME, "FurnishFinder"),
  tagline: "Furnished homes for monthly stays",
  description:
    "Search furnished monthly rentals the way you think: describe the stay you want and we match homes by place, style, season and needs. Built for travel nurses, corporate travelers, relocations and remote workers, with fair terms for hosts.",
  url: or(process.env.NEXT_PUBLIC_APP_URL, "http://localhost:3000").replace(/\/$/, ""),
  legalEntity: or(process.env.NEXT_PUBLIC_LEGAL_ENTITY, "FurnishFinder, Inc."),
  legalAddress: or(process.env.NEXT_PUBLIC_LEGAL_ADDRESS, "[Company mailing address]"),
  governingLaw: or(process.env.NEXT_PUBLIC_GOVERNING_LAW, "Delaware"),
  emails: {
    support: or(process.env.NEXT_PUBLIC_SUPPORT_EMAIL, "support@example.com"),
    legal: or(process.env.NEXT_PUBLIC_LEGAL_EMAIL, "legal@example.com"),
    privacy: or(process.env.NEXT_PUBLIC_PRIVACY_EMAIL, "privacy@example.com"),
    copyright: or(process.env.NEXT_PUBLIC_COPYRIGHT_EMAIL, "copyright@example.com"),
    trust: or(process.env.NEXT_PUBLIC_TRUST_EMAIL, "trust@example.com"),
  },
  legalEffectiveDate: "December 18, 2026",
} as const;

export const absoluteUrl = (path = "/") => `${SITE.url}${path.startsWith("/") ? path : `/${path}`}`;
