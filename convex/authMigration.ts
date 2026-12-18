import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { isActiveDoc, isRemoved } from "./lib/auth";
import { offboardNativeUser } from "./lib/accountOffboarding";
import { canonicalEmail } from "../lib/email-contact";
import { userError } from "./lib/errors";

/**
 * Legacy (Clerk era) migration support. Everything that still knows about the previous
 * provider lives in this file, the legacy tombstone in lib/auth.ts and the schema's
 * legacy fields. Runbook: docs/auth.md (M0-M3).
 */

/**
 * One-release fallback for the renamed proof-partition settings
 * (CLERK_CONTACT_MODE -> AUTH_CONTACT_MODE, CLERK_EMAIL_MODE -> AUTH_EMAIL_MODE),
 * so existing proofs keep their mode if the new names are not set yet. Remove at M3.
 */
export function legacyModeSetting(kind: "contact" | "email") {
  return kind === "contact"
    ? process.env.CLERK_CONTACT_MODE
    : process.env.CLERK_EMAIL_MODE;
}

/** Strips legacy identity fields from a user document before it leaves the server. */
export function withoutLegacyFields<T extends Partial<Doc<"users">>>(user: T) {
  const {
    clerkId: _id,
    clerkDeletedAt: _deleted,
    legacyVerifiedEmail: _email,
    // Server-side index text (lib/userSearch.ts); never part of a client view.
    searchText: _search,
    ...rest
  } = user;
  return rest;
}

/** M3 switch: set AUTH_LEGACY_LINKING=off on the deployment to stop legacy linking. */
export function legacyLinkingOpen() {
  return process.env.AUTH_LEGACY_LINKING !== "off";
}

/**
 * Unlinked legacy rows whose imported, provider-verified email equals `email`.
 * - `candidates`: rows that may link. Removed rows (owner deletions, legacy
 *   tombstones) and rows already linked to a Better Auth user never are.
 * - `suspended`: an unlinked row with this email is suspended by staff. Suspension
 *   is not a deletion, so it must not be escaped by signing in again: callers refuse
 *   instead of creating a fresh account (00-plan C7). This holds even when the row was
 *   also removed, so deleting a suspended account does not clear the suspension.
 */
export async function legacyLinkMatches(ctx: QueryCtx | MutationCtx, email: string) {
  const candidates: Doc<"users">[] = [];
  let suspended = false;
  // The suspension check outlives the M3 switch; only linking stops.
  const linking = legacyLinkingOpen();
  const rows = await ctx.db
    .query("users")
    .withIndex("by_legacy_verified_email", (q) => q.eq("legacyVerifiedEmail", email))
    .take(10);
  for (const row of rows) {
    if (row.authUserId !== undefined) continue;
    if (row.suspendedAt !== undefined) suspended = true;
    else if (linking && (await isActiveDoc(ctx, row))) candidates.push(row);
  }
  return { candidates, suspended };
}

/**
 * M1: record the email the legacy provider had verified for a legacy row. Run by the
 * operator import script while the previous provider still answers. `users.email` was
 * client-supplied and is never used as proof.
 */
export const importLegacyEmail = internalMutation({
  args: { clerkId: v.string(), email: v.string() },
  returns: v.union(
    v.literal("imported"),
    v.literal("unchanged"),
    v.literal("no_row"),
    v.literal("removed"),
    v.literal("linked"),
    v.literal("invalid_email"),
  ),
  handler: async (ctx, args) => {
    let email: string;
    try {
      email = canonicalEmail(args.email);
    } catch {
      return "invalid_email" as const;
    }
    const row = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();
    if (!row) return "no_row" as const;
    if (await isRemoved(ctx, row)) return "removed" as const;
    if (row.authUserId !== undefined) return "linked" as const;
    if (row.legacyVerifiedEmail === email) return "unchanged" as const;
    await ctx.db.patch(row._id, { legacyVerifiedEmail: email });
    return "imported" as const;
  },
});

/** M0: counts that decide Path S or L. Paginated; run until `isDone`. */
export const legacyCounts = internalQuery({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: v.object({
    scanned: v.number(),
    legacyUnlinked: v.number(),
    withVerifiedEmail: v.number(),
    linked: v.number(),
    removed: v.number(),
    continueCursor: v.string(),
    isDone: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("users")
      .paginate({ cursor: args.cursor, numItems: 200 });
    let legacyUnlinked = 0,
      withVerifiedEmail = 0,
      linked = 0,
      removed = 0;
    for (const row of page.page) {
      if (await isRemoved(ctx, row)) removed++;
      else if (row.authUserId !== undefined) linked++;
      else if (row.clerkId !== undefined) {
        legacyUnlinked++;
        if (row.legacyVerifiedEmail) withVerifiedEmail++;
      }
    }
    return {
      scanned: page.page.length,
      legacyUnlinked,
      withVerifiedEmail,
      linked,
      removed,
      continueCursor: page.continueCursor,
      isDone: page.isDone,
    };
  },
});

/** Open link reviews, for the operator. */
export const openLinkReviews = internalQuery({
  args: {},
  handler: async (ctx) =>
    ctx.db
      .query("authLinkReviews")
      .withIndex("by_resolved", (q) => q.eq("resolvedAt", undefined))
      .take(100),
});

async function linkRow(
  ctx: MutationCtx,
  row: Doc<"users">,
  authUserId: string,
) {
  if (row.authUserId !== undefined)
    throw userError("This account is already linked to a sign-in.");
  if (!(await isActiveDoc(ctx, row)))
    throw userError("This account is no longer available.");
  const taken = await ctx.db
    .query("users")
    .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
    .unique();
  if (taken) throw userError("This sign-in is already linked to an account.");
  // Role, listings, threads and billing stay with the row; only the link is added.
  await ctx.db.patch(row._id, { authUserId });
}

/**
 * Operator decision on a review (admin account or ambiguous match). A human checks
 * the person's identity first. Linking never changes the row's role.
 * `npx convex run authMigration:approveLink '{"reviewId":"…","userId":"…"}'`
 */
export const approveLink = internalMutation({
  args: { reviewId: v.id("authLinkReviews"), userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const review = await ctx.db.get(args.reviewId);
    if (!review || review.resolvedAt !== undefined)
      throw userError("This review is not open.");
    if (!review.candidateIds.includes(args.userId))
      throw userError("Choose one of the review's candidate accounts.");
    const row = (await ctx.db.get(args.userId))!;
    await linkRow(ctx, row, review.authUserId);
    await ctx.db.patch(review._id, {
      resolvedAt: Date.now(),
      resolution: "linked",
      linkedUserId: row._id,
    });
    return null;
  },
});

export const dismissLinkReview = internalMutation({
  args: { reviewId: v.id("authLinkReviews") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const review = await ctx.db.get(args.reviewId);
    if (!review || review.resolvedAt !== undefined)
      throw userError("This review is not open.");
    await ctx.db.patch(review._id, {
      resolvedAt: Date.now(),
      resolution: "dismissed",
    });
    return null;
  },
});

/**
 * Copies legacy deletion markers (`clerkDeletedAt`, webhook tombstones) onto
 * `offboardedAt`. Rows that already have `offboardedAt` are skipped, so a re-run only
 * touches what is left (fixes 04-backend-audit M10). Run once after deploy, then at M3.
 */
export const backfillOffboarded = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: v.object({ updated: v.number(), isDone: v.boolean() }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("users")
      .paginate({ cursor: args.cursor, numItems: 100 });
    let updated = 0;
    for (const row of page.page) {
      if (row.offboardedAt !== undefined) continue;
      let at = row.clerkDeletedAt;
      if (at === undefined && row.clerkId) {
        const snapshot = (
          await ctx.db
            .query("clerkContactSnapshots")
            .withIndex("by_clerk_mode", (q) => q.eq("clerkId", row.clerkId!))
            .take(2)
        ).find((s) => s.deleted);
        at = snapshot?.eventAt;
      }
      if (at === undefined) continue;
      await offboardNativeUser(ctx, row, at);
      updated++;
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.authMigration.backfillOffboarded, {
        cursor: page.continueCursor,
      });
    return { updated, isDone: page.isDone };
  },
});
