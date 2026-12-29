import { canChooseMode } from "../lib/dashboard-access";
import { applyAccountRole, requireLiveSession } from "./lib/accountRoles";
import {
  ACCOUNT_SUSPENDED,
  assertSubjectActive,
  findActiveUser,
  isActiveDoc,
} from "./lib/auth";
import { previewPasswordOnly } from "./lib/globePreview";
import { currentAuthUser } from "./lib/authUsers";
import { legacyLinkMatches, withoutLegacyFields } from "./authMigration";
import { applySignupReferral } from "./referrals";
import { canonicalEmail } from "../lib/email-contact";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { billingMode } from "../lib/billing";
import { identityPassed, publiclyVisible } from "./lib/publication";
import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  canonicalPhone,
  PHONE_PROOF_LIFETIME,
} from "../lib/contact-verification";
import { currentPhoneProof, contactMode } from "./lib/contacts";
import { requireUser } from "./lib/auth";
import { queueNameSync } from "./lib/inbox";
import { profileView } from "./lib/profileImages";
import { canReadTraveler } from "./lib/reviews";
import { userError } from "./lib/errors";
import { audit } from "./lib/audit";
import {
  USER_SEARCH_MIGRATION,
  syncUserSearchText,
  userSearchText,
} from "./lib/userSearch";

const REFERRAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const accountStatus = (user: Doc<"users">) =>
  user.accountTypePending === true ? ("pending_type" as const) : ("ready" as const);

/** The signed-in account as the app shows it. Legacy and linking fields stay server-side. */
async function accountView(ctx: QueryCtx | MutationCtx, user: Doc<"users">) {
  const view = withoutLegacyFields(await profileView(ctx, user));
  return {
    ...view,
    role: user.role === "landlord" ? user.activeMode ?? user.role : user.role,
    phoneVerified: currentPhoneProof(user),
  };
}

function displayName(name: string, email: string) {
  return name.trim() || email.split("@")[0] || "Getaway member";
}

/**
 * Called after every sign-in. Finds or creates the caller's app account, deriving
 * name and email from the Better Auth user server-side (never from client input).
 * Links a legacy account only through its imported, provider-verified email, and
 * never auto-links or creates an admin (02 section 6, M2).
 */
export const ensureCurrent = mutation({
  args: { referralCode: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Please sign in to continue.");
    const authUser = await currentAuthUser(ctx);
    if (!authUser || authUser._id !== identity.subject)
      throw userError("Your sign-in expired. Log in again.");
    const existing = await assertSubjectActive(ctx, authUser._id);
    if (existing) {
      if (args.referralCode)
        await applySignupReferral(ctx, existing, args.referralCode, REFERRAL_WINDOW_MS);
      return { status: accountStatus(existing), user: await accountView(ctx, existing) };
    }
    // The password-only catalog has no mail sender. An unverified address
    // is a login identifier only, never proof of ownership of an earlier row.
    if (!authUser.emailVerified && !previewPasswordOnly)
      throw userError("Confirm your email first.");
    let email: string;
    try {
      email = canonicalEmail(authUser.email);
    } catch {
      throw userError("A verified account email is required.");
    }
    const { candidates, suspended } = await legacyLinkMatches(ctx, email);
    if (!authUser.emailVerified && candidates.length)
      throw userError("Confirm your email first.");
    // A suspended legacy account with this email is not escaped by signing in again.
    if (suspended) throw userError(ACCOUNT_SUSPENDED);
    const reviews = await ctx.db
      .query("authLinkReviews")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUser._id))
      .take(20);
    if (reviews.some((review) => review.resolvedAt === undefined))
      return { status: "link_review" as const, user: null };
    // An operator dismissed the match for this sign-in: it gets a separate, new
    // account instead of a fresh review on every sign-in (docs/auth.md, M2).
    const dismissed = reviews.some((review) => review.resolution === "dismissed");
    const links = dismissed ? [] : candidates;

    if (links.length > 1 || links[0]?.role === "admin") {
      await ctx.db.insert("authLinkReviews", {
        authUserId: authUser._id,
        email,
        candidateIds: links.map((c) => c._id),
        reason: links.length > 1 ? "ambiguous" : "admin_account",
        createdAt: Date.now(),
      });
      return { status: "link_review" as const, user: null };
    }
    const name = displayName(authUser.name, email);
    let userId;
    if (links.length === 1) {
      // The legacy account keeps its ID, role, listings, threads and billing.
      const legacy = links[0];
      userId = legacy._id;
      await ctx.db.patch(legacy._id, { authUserId: authUser._id, email });
      await syncUserSearchText(ctx, legacy._id);
    } else {
      userId = await ctx.db.insert("users", {
        authUserId: authUser._id,
        name,
        email,
        avatar: authUser.image ?? undefined,
        searchText: userSearchText({ name, email }),
        role: "tenant",
        accountTypePending: true,
        createdAt: Date.now(),
      });
    }
    const user = (await ctx.db.get(userId))!;
    if (args.referralCode)
      await applySignupReferral(ctx, user, args.referralCode, REFERRAL_WINDOW_MS);
    return { status: accountStatus(user), user: await accountView(ctx, user) };
  },
});

/** The signed-in account, or null when signed out or not set up yet. */
export const current = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await findActiveUser(ctx, identity.subject);
    return user ? await accountView(ctx, user) : null;
  },
});

// A personal workspace preference, never a general role assignment. The
// caller is derived from a live session and cannot select another account.
export const setWorkspace = mutation({
  args: {
    mode: v.union(v.literal("tenant"), v.literal("landlord")),
    enableBoth: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { mode, enableBoth }) => {
    const user = await requireUser(ctx);
    if (!canChooseMode(user)) throw userError("This account is managed by an administrator.");
    await requireLiveSession(ctx, user);
    if (!user.activeMode && !enableBoth)
      throw userError("Choose travel and hosting first.");
    if (user.activeMode === mode) return null;
    const enabling = !user.activeMode;
    await ctx.db.patch(user._id, {
      ...(enabling ? {
        role: "landlord" as const,
        accountTypePending: false,
        accountTypeSelectedAt: Date.now(),
        accountTypeChangedBy: user._id,
      } : {}),
      activeMode: mode,
    });
    await audit(ctx, {
      actorId: user._id, targetType: "users", targetId: user._id,
      action: enabling ? "workspace.enableBoth" : "workspace.switch",
      detail: { from: user.activeMode ?? user.role, to: mode },
    });
    return null;
  },
});

export const updateRole = mutation({
  args: {
    userId: v.id("users"),
    role: v.union(
      v.literal("tenant"),
      v.literal("landlord"),
      v.literal("admin"),
    ),
  },
  handler: async (ctx, args) => {
    const caller = await requireUser(ctx);
    const previous = await applyAccountRole(ctx, caller, args.userId, args.role);
    if (previous.role !== args.role)
      await audit(ctx, {
        actorId: caller._id,
        action: previous.accountTypePending ? "role.select" : "role.change",
        targetType: "users",
        targetId: args.userId,
        detail: { from: previous.role, to: args.role },
      });
    return await ctx.db.get(args.userId);
  },
});

export const getById = query({
  args: { id: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller || (caller._id !== args.id && caller.role !== "admin"))
      return null;
    const found = await ctx.db.get(args.id);
    return found ? profileView(ctx, found) : null;
  },
});

/** Profile text limits (04 L2). Public profile fields stay short and plain. */
const PROFILE_LIMITS = {
  firstName: { label: "First name", max: 60 },
  lastName: { label: "Last name", max: 60 },
  displayName: { label: "Display name", max: 80 },
  phone: { label: "Phone number", max: 32 },
  city: { label: "City", max: 100 },
  state: { label: "State", max: 60 },
  zip: { label: "ZIP code", max: 12 },
  hometown: { label: "Hometown", max: 100 },
  occupation: { label: "Occupation", max: 100 },
  company: { label: "Company", max: 120 },
  bio: { label: "Bio", max: 2000 },
  petInfo: { label: "Pet details", max: 1000 },
} as const;

/** Names that would read as the platform speaking (04 L2). */
const RESERVED_NAME = /\b(getaway|globe|support|admin|administrator|staff|moderator|official)\b/i;
function assertAllowedName(value: string) {
  if (RESERVED_NAME.test(value))
    throw userError(
      "Choose a display name that does not look like Getaway staff or support.",
    );
}

export const updateProfile = mutation({
  args: {
    userId: v.id("users"),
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
    linkedinVerified: v.optional(v.boolean()),
    profilePhoto: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");

    // Only allow editing own profile (admins can edit any)
    if (caller.role !== "admin" && caller._id !== args.userId) {
      throw userError("Not authorized to edit this profile");
    }

    if (args.linkedinVerified === true)
      throw userError(
        "A LinkedIn badge requires a verified provider connection.",
      );
    const { userId, ...fields } = args;
    const user = await ctx.db.get(userId);
    if (!user) throw userError("User not found");

    if (
      (args.profilePhoto !== undefined &&
        args.profilePhoto !== user.profilePhoto) ||
      (args.petPhoto !== undefined && args.petPhoto !== user.petPhoto)
    )
      throw userError(
        "Use the profile photo editor to upload, replace or remove photos.",
      );
    const patch: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      if (typeof value === "string") {
        const limit = PROFILE_LIMITS[key as keyof typeof PROFILE_LIMITS];
        if (limit && value.trim().length > limit.max)
          throw userError(`${limit.label} can be at most ${limit.max} characters.`);
      }
      patch[key] = value;
    }
    if (args.displayName !== undefined && args.displayName !== user.displayName)
      assertAllowedName(args.displayName);
    if (args.phone !== undefined) {
      const phone = args.phone.trim() ? canonicalPhone(args.phone) : "";
      patch.phone = phone;
      if (phone !== user.phone) {
        patch.listingPhoneConsent = undefined;
        patch.phoneVerified = false;
        patch.phoneVerificationSource = undefined;
        patch.phoneVerificationMode = undefined;
        patch.phoneVerifiedAt = undefined;
        patch.phoneVerificationExpiresAt = undefined;
        patch.phoneRevision = (user.phoneRevision ?? 0) + 1;
        patch.phoneProofAfter = Math.floor(Date.now() / 1000) + 1;
      }
    }
    await ctx.db.patch(userId, patch);
    await syncUserSearchText(ctx, userId);
    if (args.displayName !== undefined && args.displayName !== user.displayName)
      await queueNameSync(ctx, userId);
    return await ctx.db.get(userId);
  },
});

/**
 * Records a phone proof only when the signed-in Better Auth user has verified this
 * exact number (SMS OTP through the phoneNumber plugin), read server-side with a live
 * session. No SMS provider is configured yet (decision D2), so this refuses until one is.
 */
export const confirmPhone = mutation({
  args: { phone: v.string() },
  returns: v.object({ phone: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const authUser = await currentAuthUser(ctx);
    const phone = canonicalPhone(args.phone),
      now = Date.now();
    if (
      !authUser ||
      authUser._id !== user.authUserId ||
      authUser.phoneNumberVerified !== true ||
      authUser.phoneNumber !== phone
    )
      throw userError(
        "Your sign-in account has not confirmed this number. Verify it and try again. Contact support if confirmation is unavailable.",
      );
    const mode = contactMode();
    const expiresAt = now + PHONE_PROOF_LIFETIME;
    await ctx.db.patch(user._id, {
      phone,
      phoneVerified: true,
      phoneVerificationSource: "betterAuth",
      phoneVerificationMode: mode,
      phoneVerifiedAt: now,
      phoneVerificationExpiresAt: expiresAt,
      phoneRevision: (user.phoneRevision ?? 0) + (user.phone === phone ? 0 : 1),
    });
    await ctx.scheduler.runAt(expiresAt, internal.users.expirePhone, {
      userId: user._id,
      expiresAt,
    });
    return { phone, expiresAt };
  },
});

export const expirePhone = internalMutation({
  args: { userId: v.id("users"), expiresAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (
      user &&
      user.phoneVerificationExpiresAt === args.expiresAt &&
      Date.now() >= args.expiresAt
    )
      await ctx.db.patch(user._id, { phoneVerified: false });
    return null;
  },
});

export const revokePhone = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await ctx.db.patch(user._id, {
      listingPhoneConsent: undefined,
      phoneVerified: false,
      phoneVerificationSource: undefined,
      phoneVerificationMode: undefined,
      phoneVerifiedAt: undefined,
      phoneVerificationExpiresAt: undefined,
      phoneRevision: (user.phoneRevision ?? 0) + 1,
      phoneProofAfter: Math.floor(Date.now() / 1000) + 1,
    });
    return null;
  },
});

export const getPublicProfile = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user || !(await isActiveDoc(ctx, user))) return null;
    // Enabling hosting alone must not make a traveler's profile public.
    const privateProfile = user.role !== "landlord" || !!user.activeMode;
    const travelerAccess = privateProfile && await canReadTraveler(ctx, user._id);
    if (privateProfile && !travelerAccess) {
      if (user.role !== "landlord") return null;
      const homes = await ctx.db.query("listings")
        .withIndex("by_owner_public_created", q => q.eq("landlordId", user._id).eq("status", "active"))
        .order("desc").take(10);
      let visible = false;
      for (const home of homes) {
        if (await publiclyVisible(ctx, home)) { visible = true; break; }
      }
      if (!visible) return null;
    }
    const visible = await profileView(ctx, user);
    const identityVerified = await identityPassed(ctx, user);
    return {
      _id: user._id,
      name: user.name,
      displayName: user.displayName,
      avatar: visible.avatar,
      profilePhoto: visible.profilePhoto,
      petInfo: user.activeMode && !travelerAccess ? undefined : user.petInfo,
      petPhoto: user.activeMode && !travelerAccess ? undefined : visible.petPhoto,
      city: user.city,
      state: user.state,
      occupation: user.occupation,
      bio: user.bio,
      linkedinVerified: false,
      identityVerified,
      identityTestMode: identityVerified ? billingMode() === "test" : false,
      createdAt: user.createdAt,
    };
  },
});

/**
 * Bounded backfill of `searchText` for accounts created before it existed.
 * Run once after deploying: `npx convex run users:backfillSearchText`. Each run
 * patches one page and schedules the next; when it finishes it marks the
 * `userSearchTextV1` migration complete, which switches the admin name search
 * to the `search_people` index (lib/adminAccounts.ts).
 */
export const backfillSearchText = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    let migration = await ctx.db
      .query("dataMigrations")
      .withIndex("by_name", (q) => q.eq("name", USER_SEARCH_MIGRATION))
      .unique();
    if (migration?.complete) return null;
    if (!migration) {
      const id = await ctx.db.insert("dataMigrations", {
        name: USER_SEARCH_MIGRATION,
        cursor: null,
        complete: false,
      });
      migration = (await ctx.db.get(id))!;
    }
    const result = await ctx.db
      .query("users")
      .paginate({ numItems: 100, cursor: migration.cursor });
    for (const user of result.page) {
      const searchText = userSearchText(user);
      if (user.searchText !== searchText) await ctx.db.patch(user._id, { searchText });
    }
    await ctx.db.patch(migration._id, {
      cursor: result.continueCursor,
      complete: result.isDone,
    });
    if (!result.isDone)
      await ctx.scheduler.runAfter(0, internal.users.backfillSearchText, {});
    return null;
  },
});
