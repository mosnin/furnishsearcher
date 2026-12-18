import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

/** Codes emailed to one address per window, across every IP and code type. */
export const CODE_SENDS_PER_WINDOW = 5;
export const CODE_SEND_WINDOW_MS = 60 * 60 * 1000;

/**
 * Counts one code email to `email` and says whether it may be sent. Better Auth's
 * per-IP limits do not stop many IPs from mailing one inbox (email bombing), and each
 * new code gives a fresh set of guesses; this caps both per address. Old rows are
 * pruned as it goes.
 */
export const allowCodeSend = internalMutation({
  args: { email: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    const now = Date.now();
    for (const stale of await ctx.db
      .query("authEmailSends")
      .withIndex("by_window_start", (q) =>
        q.lt("windowStart", now - CODE_SEND_WINDOW_MS),
      )
      .take(20))
      if (stale.email !== email) await ctx.db.delete(stale._id);
    const row = await ctx.db
      .query("authEmailSends")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    if (!row || now - row.windowStart >= CODE_SEND_WINDOW_MS) {
      if (row) await ctx.db.patch(row._id, { windowStart: now, count: 1 });
      else await ctx.db.insert("authEmailSends", { email, windowStart: now, count: 1 });
      return true;
    }
    if (row.count >= CODE_SENDS_PER_WINDOW) return false;
    await ctx.db.patch(row._id, { count: row.count + 1 });
    return true;
  },
});
