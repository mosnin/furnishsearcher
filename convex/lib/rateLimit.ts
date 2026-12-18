import type { MutationCtx } from "../_generated/server";

/**
 * Fixed-window rate limiter backed by the `rateLimits` table.
 * key: e.g. `message:<userId>` or `waitlist:<emailHash>`.
 * Throws when the caller exceeds `limit` events per `windowMs`.
 */
export async function rateLimit(ctx: MutationCtx, key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const windowStart = now - (now % windowMs);
  const row = await ctx.db
    .query("rateLimits")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();
  if (!row || row.windowStart !== windowStart) {
    if (row) await ctx.db.patch(row._id, { windowStart, count: 1 });
    else await ctx.db.insert("rateLimits", { key, windowStart, count: 1 });
    return;
  }
  if (row.count >= limit) throw new Error("Too many requests. Please slow down and try again shortly.");
  await ctx.db.patch(row._id, { count: row.count + 1 });
}
