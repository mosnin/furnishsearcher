import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { rateLimit } from "./lib/rateLimit";
import { cleanOptional } from "./lib/bookingRules";

/** User-submitted moderation reports. Admin side lives in admin.ts. */

const targetType = v.union(v.literal("listing"), v.literal("user"), v.literal("message"), v.literal("review"));
const reason = v.union(
  v.literal("scam"),
  v.literal("inaccurate"),
  v.literal("offensive"),
  v.literal("discrimination"),
  v.literal("safety"),
  v.literal("spam"),
  v.literal("other")
);

export const create = mutation({
  args: { targetType, targetId: v.string(), reason, details: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const details = cleanOptional(args.details, "Details", 2000);
    let id: string | null = null;
    if (args.targetType === "user") {
      const uid = ctx.db.normalizeId("users", args.targetId);
      if (uid && (await ctx.db.get(uid))) id = uid;
      if (id === user._id) throw new Error("You cannot report yourself.");
    } else if (args.targetType === "listing") {
      const lid = ctx.db.normalizeId("listings", args.targetId);
      if (lid && (await ctx.db.get(lid))) id = lid;
    } else if (args.targetType === "review") {
      const rid = ctx.db.normalizeId("reviews", args.targetId);
      if (rid && (await ctx.db.get(rid))) id = rid;
    } else {
      // Only a participant can report a message (they are the only ones who can see it).
      const mid = ctx.db.normalizeId("messages", args.targetId);
      const m = mid ? await ctx.db.get(mid) : null;
      if (m && (m.senderId === user._id || m.receiverId === user._id)) id = m._id;
    }
    if (!id) throw new Error("Reported item not found");
    const targetId = id;
    const existing = await ctx.db
      .query("reports")
      .withIndex("by_target", (q) => q.eq("targetType", args.targetType).eq("targetId", targetId))
      .take(200);
    const mine = existing.find((r) => r.reporterId === user._id && r.status === "open");
    if (mine) return { reportId: mine._id, duplicate: true };
    await rateLimit(ctx, `report:${user._id}`, 10, 60 * 60_000);
    const reportId = await ctx.db.insert("reports", {
      reporterId: user._id,
      targetType: args.targetType,
      targetId,
      reason: args.reason,
      details,
      status: "open",
      createdAt: Date.now(),
    });
    return { reportId, duplicate: false };
  },
});
