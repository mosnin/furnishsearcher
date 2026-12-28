import { getAuthConfigProvider } from "@convex-dev/better-auth/auth-config";
import type { AuthConfig } from "convex/server";

// Convex verifies the 15-minute JWTs minted by Better Auth's convex() plugin.
// Without a static JWKS, Convex fetches {CONVEX_SITE_URL}/api/auth/convex/jwks.
export default {
  providers: [getAuthConfigProvider({ jwks: process.env.JWKS })],
} satisfies AuthConfig;
