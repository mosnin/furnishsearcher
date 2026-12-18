import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { LEGAL_DOCS } from "@/lib/legal";
import { TOP_CITIES } from "@/lib/cities";

const STATIC_ROUTES = [
  "", "/search", "/waitlist", "/list-your-property", "/how-it-works", "/about", "/pricing", "/contact",
  "/cities", "/market-insights", "/resources", "/guides/travel-nurse", "/guides/corporate-housing",
  "/guides/moving", "/housing-request", "/legal",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    ...STATIC_ROUTES.map((path) => ({
      url: `${SITE.url}${path}`,
      lastModified: now,
      changeFrequency: (path === "" || path === "/search" ? "daily" : "monthly") as "daily" | "monthly",
      priority: path === "" ? 1 : path === "/search" ? 0.9 : 0.6,
    })),
    ...LEGAL_DOCS.map((d) => ({ url: `${SITE.url}/${d.slug}`, lastModified: now, changeFrequency: "yearly" as const, priority: 0.3 })),
    ...TOP_CITIES.map((c) => ({
      url: `${SITE.url}/search?city=${encodeURIComponent(c.name)}&state=${c.stateCode}`,
      lastModified: now,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];
}
