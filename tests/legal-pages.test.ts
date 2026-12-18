import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LEGAL_DOCS,
  footerLegalLinks,
  formatLegalDate,
  legalMailbox,
  publishedLegalDocs,
} from "../lib/legal";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) return sourceFiles(path);
    return /\.(tsx?|css)$/.test(name) ? [path] : [];
  });
}

const drafts = LEGAL_DOCS.filter((doc) => doc.status === "draft").map((doc) => doc.slug);

describe("legal registry", () => {
  it("has unique slugs, a page for each document and ISO dates", () => {
    const slugs = LEGAL_DOCS.map((doc) => doc.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const doc of LEGAL_DOCS) {
      const page = `app/${doc.slug}/page.tsx`;
      expect(existsSync(join(root, page)), page).toBe(true);
      const source = read(page);
      expect(source).toContain(`slug="${doc.slug}"`);
      expect(source).toContain(`legalMetadata(\n  "${doc.slug}"`);
      expect(doc.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("ships the five ported documents as drafts (D9)", () => {
    expect([...drafts].sort()).toEqual(
      ["cancellation-policy", "community-guidelines", "copyright", "host-terms", "nondiscrimination"],
    );
  });

  it("keeps drafts out of /legal and the footer", () => {
    const published = publishedLegalDocs().map((doc) => doc.slug);
    for (const slug of drafts) expect(published).not.toContain(slug);
    expect(footerLegalLinks()).toEqual([
      { label: "Terms", href: "/terms" },
      { label: "Privacy", href: "/privacy" },
      { label: "Cookies", href: "/cookies" },
    ]);
    expect(read("app/legal/page.tsx")).toContain("publishedLegalDocs()");
    expect(read("components/footer.tsx")).toContain("footerLegalLinks()");
  });

  it("never links a draft directly; documents use DocLink, which unlinks drafts", () => {
    const hrefs = new RegExp(`href=["'{\`]+/(${drafts.join("|")})\\b`);
    for (const file of [...sourceFiles("app"), ...sourceFiles("components"), ...sourceFiles("lib")]) {
      expect(hrefs.test(read(file)), file).toBe(false);
    }
    const docLink = read("components/legal/legal-document.tsx");
    expect(docLink).toMatch(/if \(!isLegalPublished\(slug\)\) return <>\{label\}<\/>;/);
  });

  it("asks search engines not to index drafts", () => {
    const source = read("components/legal/legal-document.tsx");
    expect(source).toMatch(/doc\.status === "draft"\s*\?\s*\{ robots: \{ index: false, follow: false \} \}/);
  });

  it("formats dates without depending on the server time zone", () => {
    expect(formatLegalDate("2026-12-18")).toBe("December 18, 2026");
    expect(formatLegalDate("2026-01-01")).toBe("January 1, 2026");
  });
});

describe("legal mailboxes (D5)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("uses the configured support and privacy addresses", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", "help@globe.test");
    vi.stubEnv("NEXT_PUBLIC_PRIVACY_EMAIL", "privacy@globe.test");
    expect(legalMailbox("support")).toBe("help@globe.test");
    expect(legalMailbox("privacy")).toBe("privacy@globe.test");
  });

  it("falls back from privacy to support, and to nothing when unset or invalid", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", " help@globe.test ");
    vi.stubEnv("NEXT_PUBLIC_PRIVACY_EMAIL", "");
    expect(legalMailbox("privacy")).toBe("help@globe.test");
    vi.stubEnv("NEXT_PUBLIC_SUPPORT_EMAIL", "not an email");
    expect(legalMailbox("support")).toBeNull();
    expect(legalMailbox("privacy")).toBeNull();
  });
});

describe("content gates (05 content H)", () => {
  const files = [...sourceFiles("app"), ...sourceFiles("components")];
  // Area F's routes and shared files (00-plan section 5).
  const ownedRoots = [
    "terms", "privacy", "cookies", "accessibility", "legal", "host-terms", "community-guidelines",
    "nondiscrimination", "cancellation-policy", "copyright", "waitlist", "about", "careers", "press",
    "affiliates", "success-stories", "contact", "housing-request", "referral", "market-insights",
    "billing", "pricing", "list-your-property", "cities", "blog", "resources", "guides",
  ].map((dir) => `app/${dir}/`);
  const owned = files.filter(
    (file) =>
      (ownedRoots.some((dir) => file.startsWith(dir)) && !file.startsWith("app/referral/join/")) ||
      /^app\/(not-found|error|global-error|layout)\.tsx$/.test(file) ||
      /^components\/(footer|public-page|checkout-button|brand)\.tsx$/.test(file) ||
      file.startsWith("components/legal/") ||
      file === "components/ui-system/public.css",
  );

  it.each([
    ["the competitor domain", /furnishfinder/i, files],
    ["unverified processors", /\b(Mapbox|Stripe|Google Analytics)\b/, files],
    ["the legacy navy", /1B2A6B|#1e3a8a|#0f2044/i, owned],
    // public.css keeps V's compatibility selectors for these classes (used by other areas' pages); only
    // markup that applies them counts.
    [
      "legacy slate, blue or amber utilities",
      /\b(?:text|bg|border)-(?:slate|blue|amber|gray)-\d/,
      owned.filter((file) => file.endsWith(".tsx")),
    ],
  ])("has no %s", (_label, pattern, scope) => {
    expect(owned.length).toBeGreaterThan(30);
    const hits = scope.filter((file) => pattern.test(read(file)));
    expect(hits).toEqual([]);
  });

  it("makes no response-time promises or referral reward claims on owned pages", () => {
    const owned = [
      "app/terms/page.tsx",
      "app/privacy/page.tsx",
      "app/cookies/page.tsx",
      "app/accessibility/page.tsx",
      "app/referral/page.tsx",
      ...drafts.map((slug) => `app/${slug}/page.tsx`),
    ];
    for (const file of owned) {
      const source = read(file);
      expect(source, file).not.toMatch(/within (one|two|2|\d+) business days?/i);
      expect(source, file).not.toMatch(/month of Pro/i);
      expect(source, file).not.toMatch(/listing a property is free|list one property at no cost/i);
    }
  });
});
