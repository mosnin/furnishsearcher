import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/guide/*/*": ["./guide-files/*.dat"] },
  experimental: { optimizePackageImports: ["jiggicons-react", "@/components/icons"] },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "**.convex.cloud" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          convexUrl: process.env.NEXT_PUBLIC_CONVEX_URL,
          convexSiteUrl: process.env.NEXT_PUBLIC_CONVEX_SITE_URL,
          rocketSignUiUrl: process.env.ROCKET_SIGN_UI_URL,
        }),
      },
    ];
  },
};

export default nextConfig;
