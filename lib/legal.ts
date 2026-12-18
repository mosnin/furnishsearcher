/** Registry of legal documents. Drives /legal, the footer and the sitemap. */
export const LEGAL_DOCS = [
  { slug: "terms", title: "Terms of Service", summary: "The agreement between you and us for using the platform." },
  { slug: "privacy", title: "Privacy Policy", summary: "What we collect, why, and the choices and rights you have." },
  { slug: "cookies", title: "Cookie Policy", summary: "Cookies and similar technologies we use and how to control them." },
  { slug: "host-terms", title: "Host Terms", summary: "Additional terms for people who list a property." },
  { slug: "community-guidelines", title: "Community Guidelines", summary: "Standards of conduct for guests, hosts and content." },
  { slug: "nondiscrimination", title: "Fair Housing & Nondiscrimination Policy", summary: "Our commitment to fair housing and how we enforce it." },
  { slug: "cancellation-policy", title: "Cancellation Policies", summary: "How Flexible, Moderate and Strict cancellation terms work." },
  { slug: "copyright", title: "Copyright & DMCA Policy", summary: "How to report infringing content and file a counter-notice." },
  { slug: "accessibility", title: "Accessibility Statement", summary: "Our accessibility commitment and how to request assistance." },
] as const;

export type LegalSlug = (typeof LEGAL_DOCS)[number]["slug"];
