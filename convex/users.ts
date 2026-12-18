import { v } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { audit, getCurrentUser, publicUser, requireUser } from "./lib/auth";
import { cleanString, hostStats, resolvePhoto } from "./listings";
import { applyReferral } from "./referrals";
import { normalizeState } from "../lib/taxonomy";

const HOUR = 60 * 60 * 1000;
const appUrl = () => (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

/** The caller's own full user document, or null when signed out / not yet synced. */
export const me = query({
  args: {},
  handler: async (ctx) => await getCurrentUser(ctx),
});

/**
 * Compatibility shim for existing client code. Returns the caller's own
 * document only when `clerkId` is the caller's; never anyone else's.
 * Prefer `users.me`.
 */
export const getByClerkId = query({
  args: { clerkId: v.string() },
  handler: async (ctx, { clerkId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || identity.subject !== clerkId) return null;
    return await getCurrentUser(ctx);
  },
});

/**
 * Upsert the caller's row from the verified Clerk identity. Called once per
 * session by the client (app/providers.tsx). New users are tenants; emails in
 * Convex env ADMIN_EMAILS (comma-separated) are promoted to admin.
 */
export const store = mutation({
  args: { referralCode: v.optional(v.string()) },
  handler: async (ctx, { referralCode }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    const email = (identity.email ?? "").trim().toLowerCase().slice(0, 254);
    const fullName = [identity.givenName, identity.familyName].filter(Boolean).join(" ");
    const name = (identity.name || fullName || email.split("@")[0] || "Member").trim().slice(0, 120);
    const avatar = identity.pictureUrl && /^https:\/\//.test(identity.pictureUrl) ? identity.pictureUrl.slice(0, 2048) : undefined;
    // Only promote on an email Clerk has verified (claim absent = Clerk default of verified primary email).
    const eligibleAdmin = Boolean(email) && identity.emailVerified !== false && adminEmails().has(email);
    const now = Date.now();

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (existing) {
      const patch: Partial<Doc<"users">> = {};
      if (name && existing.name !== name) patch.name = name;
      if (email && existing.email !== email) patch.email = email;
      if (avatar && existing.avatar !== avatar) patch.avatar = avatar;
      if (!existing.lastActiveAt || now - existing.lastActiveAt > HOUR) patch.lastActiveAt = now;
      if (eligibleAdmin && existing.role !== "admin") {
        patch.role = "admin";
        await audit(ctx, existing._id, "user.promote_admin_bootstrap", { table: "users", id: existing._id }, `from ${existing.role}`);
      }
      if (Object.keys(patch).length) await ctx.db.patch(existing._id, patch);
      return existing._id;
    }

    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      name,
      email,
      avatar,
      role: eligibleAdmin ? "admin" : "tenant",
      createdAt: now,
      lastActiveAt: now,
      onboarded: false,
      emailNotifications: true,
    });
    if (eligibleAdmin) {
      await audit(ctx, userId, "user.promote_admin_bootstrap", { table: "users", id: userId }, "on create");
    }
    if (email) {
      await ctx.scheduler.runAfter(0, internal.mailer.send, {
        to: email,
        subject: "Welcome aboard",
        heading: `Welcome, ${name.split(" ")[0]}`,
        paragraphs: [
          "Your account is ready. Search furnished monthly stays by describing what you want, save favorites, and message hosts directly.",
          "Hosting? Switch to a host account from your dashboard to list your place.",
        ],
        ctaLabel: "Get started",
        ctaUrl: `${appUrl()}/dashboard`,
      });
    }
    if (referralCode) {
      try {
        await applyReferral(ctx, referralCode, userId);
      } catch {
        // Invalid or self-referral codes never block sign-up.
      }
    }
    return userId;
  },
});

/** Self-service role switch between tenant and host. Admin roles are managed in admin.ts. */
export const setMyRole = mutation({
  args: { role: v.union(v.literal("tenant"), v.literal("landlord")) },
  handler: async (ctx, { role }) => {
    const user = await requireUser(ctx);
    if (user.role === "admin") throw new Error("Admin accounts cannot change role here");
    if (user.role === role) return { role };
    await ctx.db.patch(user._id, { role });
    await audit(ctx, user._id, "user.set_own_role", { table: "users", id: user._id }, `${user.role} -> ${role}`);
    return { role };
  },
});

const profileArgs = {
  firstName: v.optional(v.string()),
  lastName: v.optional(v.string()),
  displayName: v.optional(v.string()),
  phone: v.optional(v.string()),
  city: v.optional(v.string()),
  state: v.optional(v.string()),
  zip: v.optional(v.string()),
  hometown: v.optional(v.string()),
  occupation: v.optional(v.string()),
  company: v.optional(v.string()),
  bio: v.optional(v.string()),
  petInfo: v.optional(v.string()),
  petPhoto: v.optional(v.string()),
  profilePhoto: v.optional(v.string()),
  languages: v.optional(v.array(v.string())),
};

type ProfileInput = {
  [K in keyof typeof profileArgs]?: K extends "languages" ? string[] : string;
};

const TEXT_LIMITS: Record<string, number> = {
  firstName: 60,
  lastName: 60,
  displayName: 60,
  city: 80,
  hometown: 80,
  occupation: 80,
  company: 80,
  bio: 1000,
  petInfo: 500,
};

/**
 * Builds a validated patch. An empty string clears an optional field.
 * Verification flags are never accepted from clients.
 */
async function profilePatch(ctx: MutationCtx, input: ProfileInput) {
  const patch: Partial<Doc<"users">> = {};
  for (const [field, max] of Object.entries(TEXT_LIMITS)) {
    const raw = input[field as keyof ProfileInput];
    if (typeof raw === "string") (patch as Record<string, unknown>)[field] = cleanString(raw, field, max);
  }
  if (input.phone !== undefined) {
    const phone = cleanString(input.phone, "phone", 30);
    if (phone && !/^\+?[0-9 ()\-.]{7,30}$/.test(phone)) throw new Error("Phone number looks invalid");
    if (phone !== undefined || input.phone.trim() === "") {
      patch.phone = phone;
      patch.phoneVerified = false; // any change requires re-verification
    }
  }
  if (input.state !== undefined) {
    const s = cleanString(input.state, "state", 40);
    patch.state = s ? normalizeState(s) ?? s : undefined;
  }
  if (input.zip !== undefined) {
    const zip = cleanString(input.zip, "zip", 10);
    if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) throw new Error("ZIP must be 5 digits");
    patch.zip = zip;
  }
  for (const field of ["profilePhoto", "petPhoto"] as const) {
    const raw = input[field];
    if (raw === undefined) continue;
    patch[field] = raw.trim() ? await resolvePhoto(ctx, raw, field) : undefined;
  }
  if (input.languages !== undefined) {
    if (input.languages.length > 10) throw new Error("At most 10 languages");
    patch.languages = input.languages.map((l) => cleanString(l, "language", 40)).filter((l): l is string => !!l);
  }
  return patch;
}

export const updateProfile = mutation({
  args: profileArgs,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const patch = await profilePatch(ctx, args);
    // Do not reset phoneVerified if the number did not actually change.
    if ("phone" in patch && patch.phone === user.phone) {
      delete patch.phone;
      delete patch.phoneVerified;
    }
    if (Object.keys(patch).length) await ctx.db.patch(user._id, patch);
    return await ctx.db.get(user._id);
  },
});

export const completeOnboarding = mutation({
  args: {
    role: v.union(v.literal("tenant"), v.literal("landlord")),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    phone: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    occupation: v.optional(v.string()),
    bio: v.optional(v.string()),
  },
  handler: async (ctx, { role, ...profile }) => {
    const user = await requireUser(ctx);
    const patch = await profilePatch(ctx, profile);
    if ("phone" in patch && patch.phone === user.phone) {
      delete patch.phone;
      delete patch.phoneVerified;
    }
    const nextRole = user.role === "admin" ? "admin" : role;
    if (nextRole !== user.role) {
      await audit(ctx, user._id, "user.set_own_role", { table: "users", id: user._id }, `${user.role} -> ${nextRole} (onboarding)`);
    }
    await ctx.db.patch(user._id, { ...patch, role: nextRole, onboarded: true });
    return await ctx.db.get(user._id);
  },
});

export const updateNotificationPrefs = mutation({
  args: { emailNotifications: v.boolean() },
  handler: async (ctx, { emailNotifications }) => {
    const user = await requireUser(ctx);
    await ctx.db.patch(user._id, { emailNotifications });
    return { emailNotifications };
  },
});

/** Public profile: projected fields plus host stats. Suspended users are hidden. */
export const getPublicProfile = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user || user.suspended) return null;
    return { ...publicUser(user)!, languages: user.languages ?? [], ...(await hostStats(ctx, user._id)) };
  },
});

/** Public projection by id (kept for existing callers). Same as getPublicProfile without stats. */
export const getById = query({
  args: { id: v.id("users") },
  handler: async (ctx, { id }) => {
    const user = await ctx.db.get(id);
    if (!user || user.suspended) return null;
    return publicUser(user);
  },
});
