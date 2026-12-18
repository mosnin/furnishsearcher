import type { MetadataRoute } from "next";

/** Private and transactional areas that crawlers must not index (04 M11). */
export const DISALLOWED = [
  "/dashboard",
  "/account",
  "/onboarding",
  "/api",
  "/billing",
  "/local-preview",
  "/sign-in",
  "/sign-up",
  "/referral/join",
  "/qa",
];

export function robotsRules(url: string): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // The read-only agent API and its descriptions stay crawlable.
        allow: ["/", "/api/v1/", "/openapi.json", "/llms.txt"],
        disallow: DISALLOWED,
      },
    ],
    sitemap: `${url}/sitemap.xml`,
    host: url,
  };
}
