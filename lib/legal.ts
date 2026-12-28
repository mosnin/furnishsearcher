/**
 * Registry of Getaway's legal documents. It drives the /legal index, the legal
 * links in the footer and the legal entries of the sitemap.
 *
 * A `draft` document renders at its own URL but is not linked from /legal, the
 * footer, the sitemap or other documents, and asks search engines not to index
 * it. It becomes `published` once counsel has approved its text (decision D9).
 */
export type LegalStatus = "published" | "draft";

export type LegalDoc = {
  slug: string;
  title: string;
  summary: string;
  status: LegalStatus;
  /** ISO date (YYYY-MM-DD) of the last change to the document's text. */
  updated: string;
  /** Shown in the footer's bottom row when published. */
  footer?: boolean;
};

export const LEGAL_DOCS = [
  {
    slug: "terms",
    title: "Terms of Service",
    summary: "The agreement between you and Getaway for using the platform.",
    status: "published",
    updated: "2026-12-18",
    footer: true,
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    summary: "What we collect, why we collect it and the choices you have.",
    status: "published",
    updated: "2026-12-18",
    footer: true,
  },
  {
    slug: "cookies",
    title: "Cookie Policy",
    summary: "The cookies and browser storage Getaway uses and how to control them.",
    status: "published",
    updated: "2026-12-18",
    footer: true,
  },
  {
    slug: "accessibility",
    title: "Accessibility Statement",
    summary: "Our accessibility goals and how to report a barrier.",
    status: "published",
    updated: "2026-12-18",
  },
  {
    slug: "host-terms",
    title: "Host Terms",
    summary: "Additional terms for people who list a property.",
    status: "draft",
    updated: "2026-12-18",
  },
  {
    slug: "community-guidelines",
    title: "Community Guidelines",
    summary: "Standards of conduct for travelers, hosts and content.",
    status: "draft",
    updated: "2026-12-18",
  },
  {
    slug: "nondiscrimination",
    title: "Fair Housing and Nondiscrimination Policy",
    summary: "Our fair housing commitment and how we enforce it.",
    status: "draft",
    updated: "2026-12-18",
  },
  {
    slug: "cancellation-policy",
    title: "Cancellation Policies",
    summary: "How the Flexible, Moderate and Strict cancellation terms work.",
    status: "draft",
    updated: "2026-12-18",
  },
  {
    slug: "copyright",
    title: "Copyright and DMCA Policy",
    summary: "How to report infringing content and file a counter-notice.",
    status: "draft",
    updated: "2026-12-18",
  },
] as const satisfies readonly LegalDoc[];

export type LegalEntry = (typeof LEGAL_DOCS)[number];
export type LegalSlug = LegalEntry["slug"];

export function legalDoc(slug: LegalSlug): LegalDoc {
  const doc = LEGAL_DOCS.find((entry) => entry.slug === slug);
  if (!doc) throw new Error(`Unknown legal document: ${slug}`);
  return doc;
}

export const legalHref = (slug: LegalSlug) => `/${slug}`;

export function isLegalPublished(slug: LegalSlug) {
  return legalDoc(slug).status === "published";
}

/** Documents that may be linked from /legal and listed in the sitemap. */
export function publishedLegalDocs(): LegalEntry[] {
  return LEGAL_DOCS.filter((doc: LegalDoc) => doc.status === "published");
}

/** Published documents for the footer's bottom row, in registry order. */
export function footerLegalLinks(): { label: string; href: string }[] {
  const labels: Partial<Record<LegalSlug, string>> = {
    terms: "Terms",
    privacy: "Privacy",
    cookies: "Cookies",
  };
  return LEGAL_DOCS.filter(
    (doc) => "footer" in doc && doc.footer && doc.status === "published",
  ).map((doc) => ({
    label: labels[doc.slug] ?? doc.title,
    href: legalHref(doc.slug),
  }));
}

/** "December 18, 2026" for an ISO date, independent of the server's time zone. */
export function formatLegalDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * Mailboxes for legal pages (decision D5). Each value must be read with a
 * literal `process.env.NEXT_PUBLIC_*` so Next inlines it. When a mailbox is not
 * configured, pages point to the contact form instead of a made-up address.
 */
export function legalMailbox(kind: "support" | "privacy"): string | null {
  const support = cleanEmail(process.env.NEXT_PUBLIC_SUPPORT_EMAIL);
  if (kind === "support") return support;
  return cleanEmail(process.env.NEXT_PUBLIC_PRIVACY_EMAIL) ?? support;
}

function cleanEmail(value: string | undefined): string | null {
  const email = value?.trim();
  return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
