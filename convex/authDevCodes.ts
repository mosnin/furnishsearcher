import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { authEmailRoute } from "./lib/authEmail";

const KEEP_MS = 10 * 60 * 1000;

/**
 * Local-only capture of sign-in codes for scripts/local-preview.mjs. Refuses unless
 * every local guard holds (no Resend, loopback site URL, NODE_ENV not production,
 * AUTH_DEV_CODE_CAPTURE=1). Never reachable from a client.
 */
export const capture = internalMutation({
  args: { email: v.string(), code: v.string(), type: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (authEmailRoute(process.env) !== "capture")
      throw new Error("Sign-in code capture is only available on a local backend.");
    const now = Date.now();
    for (const old of await ctx.db
      .query("devAuthCodes")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .take(20))
      await ctx.db.delete(old._id);
    await ctx.db.insert("devAuthCodes", {
      ...args,
      createdAt: now,
      expiresAt: now + KEEP_MS,
    });
    return null;
  },
});

/** `npx convex run authDevCodes:latest '{"email":"…"}'` on a local backend only. */
export const latest = internalQuery({
  args: { email: v.string() },
  returns: v.union(v.null(), v.object({ code: v.string(), type: v.string() })),
  handler: async (ctx, args) => {
    if (authEmailRoute(process.env) !== "capture") return null;
    const row = await ctx.db
      .query("devAuthCodes")
      .withIndex("by_email", (q) => q.eq("email", args.email.toLowerCase()))
      .order("desc")
      .first();
    return row && row.expiresAt > Date.now()
      ? { code: row.code, type: row.type }
      : null;
  },
});
