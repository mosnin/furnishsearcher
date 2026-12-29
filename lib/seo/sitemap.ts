import type { MetadataRoute } from "next";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { TOP_CITIES } from "@/lib/cities";
import { legalHref, publishedLegalDocs } from "@/lib/legal";
import type { FunctionReturnType } from "convex/server";
import { withTimeout } from "./listing";

type SitemapPage = FunctionReturnType<typeof api.publicOwnerListings.sitemap>;

/** Public, indexable pages. Draft legal pages stay out until counsel approves them (D9). */
export const STATIC_ROUTES: {
  path: string;
  priority: number;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
}[] = [
  { path: "", priority: 1, changeFrequency: "daily" },
  { path: "/search", priority: 0.9, changeFrequency: "daily" },
  { path: "/cities", priority: 0.7, changeFrequency: "weekly" },
  { path: "/list-your-property", priority: 0.7, changeFrequency: "monthly" },
  { path: "/pricing", priority: 0.6, changeFrequency: "monthly" },
  { path: "/market-insights", priority: 0.6, changeFrequency: "weekly" },
  { path: "/guides/travel-nurse", priority: 0.6, changeFrequency: "monthly" },
  {
    path: "/guides/corporate-housing",
    priority: 0.6,
    changeFrequency: "monthly",
  },
  { path: "/guides/moving", priority: 0.6, changeFrequency: "monthly" },
  { path: "/resources", priority: 0.5, changeFrequency: "monthly" },
  { path: "/housing-request", priority: 0.5, changeFrequency: "monthly" },
  { path: "/about", priority: 0.5, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.5, changeFrequency: "monthly" },
  { path: "/careers", priority: 0.4, changeFrequency: "monthly" },
  { path: "/press", priority: 0.4, changeFrequency: "monthly" },
  { path: "/blog", priority: 0.4, changeFrequency: "weekly" },
  { path: "/success-stories", priority: 0.4, changeFrequency: "monthly" },
  { path: "/affiliates", priority: 0.3, changeFrequency: "monthly" },
  { path: "/waitlist", priority: 0.4, changeFrequency: "monthly" },
  { path: "/legal", priority: 0.3, changeFrequency: "yearly" },
  // Published legal pages only, from the registry in lib/legal.ts.
  ...publishedLegalDocs().map((doc) => ({
    path: legalHref(doc.slug),
    priority: 0.3,
    changeFrequency: "yearly" as const,
  })),
];

/** At most 25 pages of 200 listings (5,000 URLs) per sitemap build. */
export const MAX_LISTING_PAGES = 25;
const LISTING_TIMEOUT_MS = 4000;

/**
 * Public listing ids, newest first. Any failure (no deployment configured, a
 * timeout, an outage) returns what was read so far, so the static part of the
 * sitemap is always served.
 */
export async function listingEntries(
  client: Pick<ConvexHttpClient, "query"> | null,
): Promise<{ id: string; createdAt: number }[]> {
  if (!client) return [];
  const rows: { id: string; createdAt: number }[] = [];
  let cursor: string | null = null;
  try {
    for (let page = 0; page < MAX_LISTING_PAGES; page++) {
      const result: SitemapPage = await withTimeout(
        client.query(api.publicOwnerListings.sitemap, {
          paginationOpts: { cursor, numItems: 200 },
        }),
        LISTING_TIMEOUT_MS,
      );
      rows.push(...result.page);
      if (result.isDone) break;
      cursor = result.continueCursor;
    }
  } catch {
    // Serve the static routes and any listings already read.
  }
  return rows;
}

/** Every sitemap entry: static pages, city searches and public listings. */
export function sitemapEntries(
  base: string,
  listings: { id: string; createdAt: number }[],
  now = new Date(),
): MetadataRoute.Sitemap {
  return [
    ...STATIC_ROUTES.map(({ path, priority, changeFrequency }) => ({
      url: `${base}${path}`,
      lastModified: now,
      changeFrequency,
      priority,
    })),
    ...TOP_CITIES.map((city) => ({
      // Next writes <loc> without escaping, so the ampersand is escaped here.
      url: `${base}/search?city=${encodeURIComponent(city.name)}&amp;state=${encodeURIComponent(city.stateCode)}`,
      changeFrequency: "daily" as const,
      priority: 0.6,
    })),
    ...listings.map((listing) => ({
      url: `${base}/listings/${listing.id}`,
      lastModified: new Date(listing.createdAt),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
