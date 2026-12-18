import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { platformClientIp } from "@/lib/auth-proxy";
import { apiError } from "./http";

/**
 * `agentApi:consume` (convex/agentApi.ts). Referenced by name because the module
 * is new and `convex/_generated/api.d.ts` is frozen until the next codegen;
 * after it, this can become `api.agentApi.consume`.
 */
export const consumeRef = makeFunctionReference<
  "mutation",
  { clientKey?: string; proxySecret?: string },
  { allowed: boolean; retryAfterSeconds: number }
>("agentApi:consume");

type Client = Pick<ConvexHttpClient, "query" | "mutation">;

/** A Convex client, or null when no deployment is configured. */
export function convexClient(env = process.env): Client | null {
  const url = env.NEXT_PUBLIC_CONVEX_URL;
  return url ? new ConvexHttpClient(url) : null;
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Counts one API call for the visitor. The IP is read only from the platform's
 * trusted header (lib/auth-proxy.ts) and sent as a SHA-256 hash, never in clear.
 * Returns a 429 response when the visitor is over the limit, otherwise null.
 */
export async function rateLimited(
  client: Client,
  request: Request,
  env = process.env,
): Promise<Response | null> {
  const ip = platformClientIp(request.headers, env);
  const secret = env.AUTH_PROXY_SECRET;
  const result = await client.mutation(consumeRef, {
    clientKey: ip ? await sha256Hex(`globe-api-v1:${ip}`) : undefined,
    proxySecret: secret || undefined,
  });
  if (result.allowed) return null;
  return apiError(
    429,
    "rate_limited",
    "Too many requests. Wait a moment and try again.",
    { "Retry-After": String(result.retryAfterSeconds) },
  );
}
