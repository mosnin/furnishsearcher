import { convexBetterAuthNextJs } from "@convex-dev/better-auth/nextjs";
import { proxiedAuthHeaders } from "./auth-proxy";

/**
 * Server-side Better Auth helpers for Next.js. Created on first use, not at import,
 * so `next build` and route-module loading need no auth environment (00-plan A2).
 */
type Helpers = ReturnType<typeof convexBetterAuthNextJs>;
let helpers: Helpers | undefined;

/** The deployment's `.convex.site` URL, derived from the `.convex.cloud` URL if unset. */
export function convexSiteUrl(env: Record<string, string | undefined> = process.env) {
  if (env.NEXT_PUBLIC_CONVEX_SITE_URL) return env.NEXT_PUBLIC_CONVEX_SITE_URL;
  const cloud = env.NEXT_PUBLIC_CONVEX_URL ?? "";
  return /\.convex\.cloud\/?$/.test(cloud)
    ? cloud.replace(/\.convex\.cloud\/?$/, ".convex.site")
    : undefined;
}

function auth(): Helpers {
  if (!helpers) {
    const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
    const siteUrl = convexSiteUrl();
    if (!convexUrl || !siteUrl)
      throw new Error(
        "Sign-in is not configured: set NEXT_PUBLIC_CONVEX_URL and NEXT_PUBLIC_CONVEX_SITE_URL.",
      );
    helpers = convexBetterAuthNextJs({ convexUrl, convexSiteUrl: siteUrl });
  }
  return helpers;
}

/**
 * The request Convex receives: the visitor's platform IP and the shared proxy secret
 * are added so Better Auth rate-limits per visitor (lib/auth-proxy.ts). Production
 * refuses to forward without the secret, because every visitor would then share one
 * rate-limit bucket.
 */
export function forwardedAuthRequest(
  request: Request,
  env: Record<string, string | undefined> = process.env,
) {
  if (env.NODE_ENV === "production" && !env.AUTH_PROXY_SECRET)
    throw new Error("Sign-in is not configured: set AUTH_PROXY_SECRET.");
  return new Request(request, { headers: proxiedAuthHeaders(request.headers, env) });
}

/** Forwards `/api/auth/*` to the Convex deployment. */
export const handler = {
  GET: (request: Request) => auth().handler.GET(forwardedAuthRequest(request)),
  POST: (request: Request) => auth().handler.POST(forwardedAuthRequest(request)),
};

export const getToken = () => auth().getToken();
export const isAuthenticated = () => auth().isAuthenticated();
export const fetchAuthQuery = ((query, ...args) =>
  auth().fetchAuthQuery(query, ...args)) as Helpers["fetchAuthQuery"];
export const fetchAuthMutation = ((mutation, ...args) =>
  auth().fetchAuthMutation(mutation, ...args)) as Helpers["fetchAuthMutation"];
