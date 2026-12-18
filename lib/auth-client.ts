import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";
import { convexClient } from "@convex-dev/better-auth/client/plugins";

/**
 * Browser auth client. Requests go to this site's own `/api/auth/*` route, which
 * forwards them to the Convex deployment (app/api/auth/[...all]/route.ts), so the
 * session cookie is first-party.
 */
export const authClient = createAuthClient({
  plugins: [emailOTPClient(), convexClient()],
});

/** A fresh Convex JWT for direct HTTP calls (uploads, document downloads). */
export async function convexToken(): Promise<string | null> {
  const result = await authClient.convex.token();
  return result.data?.token ?? null;
}

/** Whether Google sign-in is configured (public build flag, decision D3). */
export const googleSignInEnabled =
  process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "1";
