/**
 * How the visitor's IP reaches Better Auth's rate limiter (docs/auth.md, "Rate limiting").
 *
 * - The Next `/api/auth/*` route reads the client IP from the hosting platform's
 *   trusted header and forwards it in `CLIENT_IP_HEADER`, together with the shared
 *   `AUTH_PROXY_SECRET` in `PROXY_SECRET_HEADER`.
 * - The Convex deployment honours `CLIENT_IP_HEADER` only when the secret matches.
 *   Better Auth reads no other IP header, so a caller-chosen `x-forwarded-for` sent
 *   straight to `.convex.site` is ignored, and such direct requests share one bucket
 *   per path instead of getting a fresh one per spoofed address.
 *
 * Shared by the Next server (lib/auth-server.ts) and Convex (convex/auth.ts); it uses
 * only web-standard APIs.
 */

export const CLIENT_IP_HEADER = "x-globe-client-ip";
export const PROXY_SECRET_HEADER = "x-globe-auth-proxy";
/** Vercel sets `x-real-ip` to the connecting client and overwrites any client value. */
export const DEFAULT_PLATFORM_IP_HEADER = "x-real-ip";

type Env = Record<string, string | undefined>;

/** A single IPv4 or IPv6 address, nothing else (no lists, ports or spaces). */
function plainIp(value: string | null | undefined) {
  const ip = value?.trim();
  if (!ip || ip.length > 45) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip))
    return ip.split(".").every((part) => Number(part) <= 255) ? ip : null;
  return /^[0-9a-f:.]+$/i.test(ip) && ip.split(":").length >= 3 ? ip : null;
}

/**
 * The visitor's IP as the hosting platform reports it. `AUTH_CLIENT_IP_HEADER` names the
 * header the platform sets and overwrites (default `x-real-ip`, which Vercel sets; for
 * example `cf-connecting-ip` behind Cloudflare). A header holding several values is not
 * trusted.
 */
export function platformClientIp(headers: Headers, env: Env = process.env) {
  const name = (env.AUTH_CLIENT_IP_HEADER || DEFAULT_PLATFORM_IP_HEADER).toLowerCase();
  return plainIp(headers.get(name));
}

/**
 * Headers for the request the Next route forwards to Convex: any incoming copy of the
 * two private headers is dropped, then the secret and the platform IP are set.
 */
export function proxiedAuthHeaders(incoming: Headers, env: Env = process.env) {
  const headers = new Headers(incoming);
  headers.delete(CLIENT_IP_HEADER);
  headers.delete(PROXY_SECRET_HEADER);
  const secret = env.AUTH_PROXY_SECRET;
  if (!secret) return headers;
  headers.set(PROXY_SECRET_HEADER, secret);
  const ip = platformClientIp(incoming, env);
  if (ip) headers.set(CLIENT_IP_HEADER, ip);
  return headers;
}

function sameSecret(expected: string, presented: string) {
  if (expected.length !== presented.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++)
    mismatch |= expected.charCodeAt(i) ^ presented.charCodeAt(i);
  return mismatch === 0;
}

/** Whether this request came through the Next route (it carries the shared secret). */
export function fromAuthProxy(headers: Headers, env: Env = process.env) {
  const secret = env.AUTH_PROXY_SECRET;
  const presented = headers.get(PROXY_SECRET_HEADER);
  return Boolean(secret && presented !== null && sameSecret(secret, presented));
}

/**
 * Convex side, before Better Auth sees the request: keeps `CLIENT_IP_HEADER` only on a
 * request that carries the secret, and never passes the secret on.
 */
export function trustedAuthRequest(request: Request, env: Env = process.env) {
  const trusted = fromAuthProxy(request.headers, env);
  if (!request.headers.has(PROXY_SECRET_HEADER) && !request.headers.has(CLIENT_IP_HEADER))
    return request;
  const headers = new Headers(request.headers);
  headers.delete(PROXY_SECRET_HEADER);
  if (!trusted) headers.delete(CLIENT_IP_HEADER);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  return new Request(request.url, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: request.redirect,
    // Required by fetch implementations for a streamed request body.
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);
}
