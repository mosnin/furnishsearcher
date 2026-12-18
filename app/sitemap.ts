import type { MetadataRoute } from "next";
import { ConvexHttpClient } from "convex/browser";
import { siteUrl } from "@/lib/seo/site";
import { listingEntries, sitemapEntries } from "@/lib/seo/sitemap";

/** Regenerated at most hourly; listings change faster than marketing pages. */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  const listings = await listingEntries(url ? new ConvexHttpClient(url) : null);
  return sitemapEntries(siteUrl(), listings);
}
