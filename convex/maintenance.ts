import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { MAX_RATE_LIMIT_WINDOW_MS } from "./lib/rateLimit";

const BATCH = 500;

/**
 * Deletes rate-limit windows that ended more than a day ago, in batches. Safe
 * because `rateLimit` refuses windows longer than 24 hours, so any row older
 * than two windows can no longer count. Runs daily from crons.ts.
 */
export const pruneRateLimits = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const cutoff = Date.now() - 2 * MAX_RATE_LIMIT_WINDOW_MS;
    const stale = await ctx.db
      .query("rateLimits")
      .withIndex("by_window", (q) => q.lt("windowStart", cutoff))
      .take(BATCH);
    for (const row of stale) await ctx.db.delete(row._id);
    if (stale.length === BATCH)
      await ctx.scheduler.runAfter(0, internal.maintenance.pruneRateLimits, {});
    return stale.length;
  },
});
