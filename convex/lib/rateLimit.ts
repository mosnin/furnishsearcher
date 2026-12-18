import type { MutationCtx } from "../_generated/server";
import { userError } from "./errors";

/** Longest supported window. `maintenance.pruneRateLimits` relies on it. */
export const MAX_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;

export const RATE_LIMITED =
  "Too many requests. Please slow down and try again shortly.";

/**
 * Fixed-window rate limit backed by the `rateLimits` table (ported from
 * 3f6a066). Counts one event for `key` and throws a `userError` once more than
 * `max` events fall in the current window of `windowMs`.
 *
 * Keys are always server-derived, for example `msg:${user._id}` or
 * `waitlist:global`; never a client-supplied id (00-plan section 5).
 * Windows are aligned to multiples of `windowMs` since the epoch, so a burst
 * across a boundary can reach up to twice `max`; use a smaller window when that
 * matters.
 */
export async function rateLimit(
  ctx: MutationCtx,
  key: string,
  options: { max: number; windowMs: number; message?: string },
): Promise<void> {
  await rateLimitAll(ctx, [{ key, ...options }]);
}

type Limit = { key: string; max: number; windowMs: number; message?: string };

/**
 * Several limits for one event, all or nothing: every window is checked
 * before any is counted, so an event refused by one limit (say the daily cap)
 * never uses up another (the hourly one). This matters to callers that catch
 * the refusal and commit the transaction anyway, such as email replies
 * (inboundEmails.finalize). Throws the message of the first limit reached.
 */
export async function rateLimitAll(ctx: MutationCtx, limits: Limit[]): Promise<void> {
  const now = Date.now();
  const checked = [];
  for (const { key, max, windowMs, message } of limits) {
    if (
      !key ||
      !Number.isInteger(max) ||
      max < 1 ||
      !Number.isInteger(windowMs) ||
      windowMs < 1000 ||
      windowMs > MAX_RATE_LIMIT_WINDOW_MS
    )
      throw new Error("rateLimit needs a key, a whole max >= 1 and a window of 1 s to 24 h.");
    const windowStart = now - (now % windowMs);
    const row = await ctx.db
      .query("rateLimits")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    const current = row && row.windowStart === windowStart ? row.count : 0;
    if (current >= max) throw userError(message ?? RATE_LIMITED);
    checked.push({ key, windowStart, row, count: current + 1 });
  }
  for (const { key, windowStart, row, count } of checked) {
    if (!row) await ctx.db.insert("rateLimits", { key, windowStart, count });
    else await ctx.db.patch(row._id, { windowStart, count });
  }
}
