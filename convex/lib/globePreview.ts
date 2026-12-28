// Only the dedicated Vercel demo uses the Clerk development instance. Neither a
// browser flag nor a copied environment variable enables this on another backend.
export const globePreview =
  process.env.GLOBE_DEMO_PREVIEW === "greedy-koala-657" &&
  process.env.CONVEX_CLOUD_URL === "https://greedy-koala-657.convex.cloud";
export const previewIssuer = "https://humane-sculpin-8348.clerk.accounts.dev";
