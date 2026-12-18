import { v } from "convex/values";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { getCurrentUser, requireUser } from "./lib/auth";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LEN = 8;
const APPLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function randomCode() {
  let s = "";
  for (let i = 0; i < CODE_LEN; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}

function normalizeCode(code: string) {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,16}$/.test(c)) return null;
  return c;
}

/**
 * Attach a referral to a newly created user. Server-only: called from
 * users.store in the same transaction as user creation.
 */
export async function applyReferral(ctx: MutationCtx, rawCode: string, newUserId: Id<"users">) {
  const code = normalizeCode(rawCode);
  if (!code) throw new Error("Invalid referral code");
  const newUser = await ctx.db.get(newUserId);
  if (!newUser) throw new Error("User not found");
  if (Date.now() - newUser.createdAt > APPLY_WINDOW_MS) throw new Error("Referral codes apply only to new accounts");
  const referrer = await ctx.db
    .query("users")
    .withIndex("by_referral_code", (q) => q.eq("referralCode", code))
    .unique();
  if (!referrer) throw new Error("Invalid referral code");
  if (referrer._id === newUserId) throw new Error("You cannot use your own referral code");
  const already = await ctx.db
    .query("referrals")
    .withIndex("by_referred_user", (q) => q.eq("referredUserId", newUserId))
    .first();
  if (already) return already._id;
  return await ctx.db.insert("referrals", {
    referrerId: referrer._id,
    referralCode: code,
    referredUserId: newUserId,
    status: "signed_up",
    createdAt: Date.now(),
  });
}

export const applyReferralCode = internalMutation({
  args: { code: v.string(), newUserId: v.id("users") },
  handler: async (ctx, { code, newUserId }) => await applyReferral(ctx, code, newUserId),
});

/** Server-side conversion marker (e.g. first completed booking). */
export const markConverted = internalMutation({
  args: { referredUserId: v.id("users") },
  handler: async (ctx, { referredUserId }) => {
    const referral = await ctx.db
      .query("referrals")
      .withIndex("by_referred_user", (q) => q.eq("referredUserId", referredUserId))
      .first();
    if (!referral || referral.status === "converted") return null;
    await ctx.db.patch(referral._id, { status: "converted", convertedAt: Date.now() });
    return referral._id;
  },
});

/** Returns the caller's referral code, creating a unique one on first call. */
export const getOrCreateCode = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    if (user.referralCode) return user.referralCode;
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = randomCode();
      const takenByUser = await ctx.db
        .query("users")
        .withIndex("by_referral_code", (q) => q.eq("referralCode", code))
        .first();
      const takenByRow = await ctx.db
        .query("referrals")
        .withIndex("by_code", (q) => q.eq("referralCode", code))
        .first();
      if (takenByUser || takenByRow) continue;
      await ctx.db.patch(user._id, { referralCode: code });
      await ctx.db.insert("referrals", {
        referrerId: user._id,
        referralCode: code,
        status: "code_created",
        createdAt: Date.now(),
      });
      return code;
    }
    throw new Error("Could not generate a referral code. Please try again.");
  },
});

/** Caller's referral stats. Referred users are shown by first name only. */
export const getMyStats = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const rows = await ctx.db
      .query("referrals")
      .withIndex("by_referrer", (q) => q.eq("referrerId", user._id))
      .order("desc")
      .take(200);
    const referred = rows.filter((r) => r.referredUserId);
    const converted = referred.filter((r) => r.status === "converted");
    const recent = await Promise.all(
      referred.slice(0, 50).map(async (r) => {
        const u = r.referredUserId ? await ctx.db.get(r.referredUserId) : null;
        return {
          _id: r._id,
          status: r.status,
          createdAt: r.createdAt,
          convertedAt: r.convertedAt,
          firstName: u ? u.firstName || u.name.split(" ")[0] || "Member" : "Member",
        };
      })
    );
    return {
      code: user.referralCode ?? null,
      totalReferrals: referred.length,
      converted: converted.length,
      referrals: recent,
    };
  },
});
