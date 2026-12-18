import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, requireUser } from "./lib/auth";
import { cleanText } from "./lib/bookingRules";

/** Saved replies for the caller (max 30). */

const MAX = 30;

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("quickReplies")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(MAX);
    return rows.map((r) => ({ _id: r._id, title: r.title, body: r.body, createdAt: r.createdAt }));
  },
});

export const create = mutation({
  args: { title: v.string(), body: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const title = cleanText(args.title, "Title", 80);
    const body = cleanText(args.body, "Reply", 2000);
    const existing = await ctx.db
      .query("quickReplies")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(MAX);
    if (existing.length >= MAX) throw new Error(`You can save up to ${MAX} quick replies.`);
    return await ctx.db.insert("quickReplies", { userId: user._id, title, body, createdAt: Date.now() });
  },
});

export const update = mutation({
  args: { id: v.id("quickReplies"), title: v.optional(v.string()), body: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get(args.id);
    if (!row || row.userId !== user._id) throw new Error("Quick reply not found");
    const patch: { title?: string; body?: string } = {};
    if (args.title !== undefined) patch.title = cleanText(args.title, "Title", 80);
    if (args.body !== undefined) patch.body = cleanText(args.body, "Reply", 2000);
    await ctx.db.patch(row._id, patch);
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("quickReplies") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get(args.id);
    if (!row || row.userId !== user._id) throw new Error("Quick reply not found");
    await ctx.db.delete(row._id);
    return null;
  },
});
