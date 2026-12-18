import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

const DAY = 24 * 60 * 60 * 1000;

/** Delete rate-limit windows older than 2 days, in batches. */
export const pruneRateLimits = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 2 * DAY;
    const stale = await ctx.db
      .query("rateLimits")
      .withIndex("by_window", (q) => q.lt("windowStart", cutoff))
      .take(500);
    for (const row of stale) await ctx.db.delete(row._id);
    if (stale.length === 500) await ctx.scheduler.runAfter(0, internal.maintenance.pruneRateLimits, {});
    return stale.length;
  },
});
