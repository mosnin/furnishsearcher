// Only the designated sample catalog or a loopback test instance can use the
// demo policy. A production deployment cannot enable this by copying a flag.
export const globePreview =
  (process.env.GLOBE_DEMO_PREVIEW === "greedy-koala-657" &&
    process.env.CONVEX_CLOUD_URL === "https://greedy-koala-657.convex.cloud") ||
  (process.env.GLOBE_DEMO_PREVIEW === "local" &&
    process.env.CONVEX_SITE_URL === "http://127.0.0.1:3211");

export const previewPasswordOnly =
  globePreview && process.env.GETAWAY_PASSWORD_ONLY === "1";
