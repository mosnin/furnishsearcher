import { getAuthConfigProvider } from "@convex-dev/better-auth/auth-config";
import { globePreview, previewIssuer } from "./lib/globePreview";
import type { AuthConfig } from "convex/server";

// Convex verifies the 15-minute JWTs minted by Better Auth's convex() plugin.
// Without a static JWKS, Convex fetches {CONVEX_SITE_URL}/api/auth/convex/jwks.
export default {
  providers: globePreview
    ? [{ domain: previewIssuer, applicationID: "convex" }]
    : [getAuthConfigProvider({ jwks: process.env.JWKS })],
} satisfies AuthConfig;
