import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { isUserError } from "./lib/errors";
import { rateLimit } from "./lib/rateLimit";

/**
 * Rate limit for the public read API under `/api/v1` (area F2).
 *
 * The Next route handler hashes the visitor's platform IP (`app/api/v1/_lib/convex.ts`)
 * and calls `consume` with that hash and the shared `AUTH_PROXY_SECRET`, the same
 * secret the auth proxy uses to vouch for a client IP (lib/auth-proxy.ts). The
 * per-visitor key is honoured only when the secret matches. Any other caller,
 * including someone calling this mutation directly with invented hashes, lands in
 * one shared bucket, so spoofing a key never earns a fresh allowance.
 */
export const PER_VISITOR = { max: 60, windowMs: 60_000 } as const;
export const SHARED = { max: 120, windowMs: 60_000 } as const;
const HASH = /^[a-f0-9]{64}$/;

function sameSecret(expected: string, presented: string) {
  if (expected.length !== presented.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++)
    mismatch |= expected.charCodeAt(i) ^ presented.charCodeAt(i);
  return mismatch === 0;
}

/** The rate-limit key for a call: per visitor when vouched for, shared otherwise. */
export function agentApiKey(
  args: { clientKey?: string; proxySecret?: string },
  secret: string | undefined = process.env.AUTH_PROXY_SECRET,
) {
  const trusted =
    !!secret &&
    args.proxySecret !== undefined &&
    sameSecret(secret, args.proxySecret) &&
    args.clientKey !== undefined &&
    HASH.test(args.clientKey);
  return trusted
    ? { key: `api:v1:ip:${args.clientKey}`, limit: PER_VISITOR }
    : { key: "api:v1:shared", limit: SHARED };
}

export const consume = mutation({
  args: {
    clientKey: v.optional(v.string()),
    proxySecret: v.optional(v.string()),
  },
  returns: v.object({
    allowed: v.boolean(),
    retryAfterSeconds: v.number(),
  }),
  handler: async (ctx, args) => {
    const { key, limit } = agentApiKey(args);
    try {
      await rateLimit(ctx, key, limit);
      return { allowed: true, retryAfterSeconds: 0 };
    } catch (error) {
      if (!isUserError(error)) throw error;
      const now = Date.now();
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((limit.windowMs - (now % limit.windowMs)) / 1000),
        ),
      };
    }
  },
});
