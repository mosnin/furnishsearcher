import { findActiveUser, isActiveDoc } from "./lib/auth";
import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { userError } from "./lib/errors";

function deriveCode(userId: string): string {
  let hash = 5381;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) + hash) ^ userId.charCodeAt(i);
    hash = hash >>> 0;
  }
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  let h = hash;
  for (let i = 0; i < 7; i++) {
    code += chars[h % chars.length];
    h = Math.floor(h / chars.length) || h * 37 + i + 1;
  }
  return code;
}

export const getOrCreateCode = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller || caller._id !== args.userId)
      throw userError("Not authorized");

    if (caller.referralCode) return caller.referralCode;

    const code = deriveCode(args.userId);
    await ctx.db.patch(args.userId, { referralCode: code });

    // Create a record so we can query by code
    await ctx.db.insert("referrals", {
      referrerId: args.userId,
      referralCode: code,
      status: "code_created",
      createdAt: Date.now(),
    });

    return code;
  },
});

/**
 * Attributes a new account to a referrer. Called only by users.ensureCurrent for the
 * signed-in caller's own row, within `windowMs` of its creation. There is no public
 * entry point that takes another user's id (04-backend-audit M2). Invalid, self or
 * repeated codes are ignored so sign-in never fails because of a referral link.
 */
export async function applySignupReferral(
  ctx: MutationCtx,
  user: Doc<"users">,
  rawCode: string,
  windowMs: number,
) {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,16}$/.test(code)) return false;
  if (Date.now() - user.createdAt > windowMs) return false;
  const referrer = await ctx.db
    .query("users")
    .withIndex("by_referral_code", (q) => q.eq("referralCode", code))
    .first();
  if (!referrer || referrer._id === user._id || !(await isActiveDoc(ctx, referrer)))
    return false;
  const alreadyReferred = await ctx.db
    .query("referrals")
    .withIndex("by_referred_user", (q) => q.eq("referredUserId", user._id))
    .first();
  if (alreadyReferred) return false;
  await ctx.db.insert("referrals", {
    referrerId: referrer._id,
    referralCode: code,
    referredUserId: user._id,
    status: "signed_up",
    createdAt: Date.now(),
  });
  return true;
}

export const markConverted = mutation({
  args: { referredUserId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller || caller.role !== "admin") throw userError("Not authorized");

    const referral = await ctx.db
      .query("referrals")
      .withIndex("by_referred_user", (q) =>
        q.eq("referredUserId", args.referredUserId),
      )
      .first();
    if (!referral) throw userError("Referral not found");
    if (referral.status === "converted") return;

    await ctx.db.patch(referral._id, {
      status: "converted",
      convertedAt: Date.now(),
    });
  },
});

export const getReferralStats = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller || caller._id !== args.userId) return null;

    const referrals = await ctx.db
      .query("referrals")
      .withIndex("by_referrer", (q) => q.eq("referrerId", args.userId))
      .collect();

    const signedUp = referrals.filter(
      (r) => r.status === "signed_up" || r.status === "converted",
    );
    const converted = referrals.filter((r) => r.status === "converted");

    return {
      code: caller.referralCode ?? null,
      totalReferrals: signedUp.length,
      converted: converted.length,
      referrals: referrals.sort((a, b) => b.createdAt - a.createdAt),
    };
  },
});
