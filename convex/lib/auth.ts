import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { components } from "../_generated/api";
import { userError } from "./errors";
type Ctx = QueryCtx | MutationCtx;

/**
 * Identity model (docs/auth.md):
 * - `identity.subject` is the Better Auth component user id; app rows link to it
 *   through `users.authUserId` (set once by `users.ensureCurrent`).
 * - Every call re-reads the app row, so offboarding and suspension apply at once,
 *   even while a 15-minute Convex JWT is still valid (decision D4).
 * - Code that asks whether some *other* user is active must use `isActiveDoc`,
 *   never a subject lookup: unlinked legacy users have no `authUserId` yet.
 */

/** The fields that mark an account as deleted by its owner (current and legacy). */
export type OffboardingMarkers = Pick<Doc<"users">, "offboardedAt" | "clerkDeletedAt">;

/** Offboarded = deleted by the account owner. `clerkDeletedAt` is the legacy marker. */
export const isOffboarded = (user: OffboardingMarkers) =>
  user.offboardedAt !== undefined || user.clerkDeletedAt !== undefined;

/** Blocked = offboarded or suspended by staff. One helper, used everywhere (00-plan C7). */
export const isAccountBlocked = (user: OffboardingMarkers & Pick<Doc<"users">, "suspendedAt">) =>
  isOffboarded(user) || user.suspendedAt !== undefined;

// Legacy tombstone: a deletion recorded by the previous provider's webhook that was
// never copied onto the row. Read-only during the legacy window (removed at M3).
async function legacyTombstoned(ctx: Ctx, user: Doc<"users">) {
  if (!user.clerkId) return false;
  const snapshots = await ctx.db
    .query("clerkContactSnapshots")
    .withIndex("by_clerk_mode", (q) => q.eq("clerkId", user.clerkId!))
    .take(2);
  return snapshots.some((snapshot) => snapshot.deleted);
}

/** Whether this stored account was deleted by its owner (offboarded or legacy tombstone). */
export async function isRemoved(ctx: Ctx, user: Doc<"users">) {
  return isOffboarded(user) || (await legacyTombstoned(ctx, user));
}

/** Whether this stored account may act and be shown. Works for unlinked legacy rows. */
export async function isActiveDoc(ctx: Ctx, user: Doc<"users">) {
  return !isAccountBlocked(user) && !(await legacyTombstoned(ctx, user));
}

async function linkedUser(ctx: Ctx, authUserId: string) {
  return ctx.db
    .query("users")
    .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
    .unique();
}

/** The app user linked to this auth subject, or null when missing or blocked. */
export async function findActiveUser(ctx: Ctx, authUserId: string) {
  const user = await linkedUser(ctx, authUserId);
  return user && (await isActiveDoc(ctx, user)) ? user : null;
}

export const ACCOUNT_UNAVAILABLE = "This sign-in account is no longer available.";
export const ACCOUNT_SUSPENDED =
  "This account is suspended. Contact support if you think this is a mistake.";

/** Throws when the subject's linked app row exists but may not act. */
export async function assertSubjectActive(ctx: Ctx, authUserId: string) {
  const user = await linkedUser(ctx, authUserId);
  if (!user) return null;
  if (user.suspendedAt !== undefined && !isOffboarded(user))
    throw userError(ACCOUNT_SUSPENDED);
  if (!(await isActiveDoc(ctx, user))) throw userError(ACCOUNT_UNAVAILABLE);
  return user;
}

export async function requireUser(ctx: Ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw userError("Please sign in to continue.");
  const user = await assertSubjectActive(ctx, identity.subject);
  if (!user) throw userError("Complete your profile first.");
  return user;
}

/**
 * Deletes every Better Auth session of this account, so no new Convex token can be
 * minted. Existing tokens stay valid for at most 15 minutes, which is why callers
 * also set an app-side block flag (`suspendedAt` / `offboardedAt`).
 * This is the only place app code writes to the component's tables (00-plan A6).
 */
export async function revokeAuthSessions(
  ctx: MutationCtx,
  user: Pick<Doc<"users">, "authUserId">,
) {
  if (!user.authUserId) return 0;
  let cursor: string | null = null;
  let deleted = 0;
  for (;;) {
    const result: { count?: number; isDone?: boolean; continueCursor?: string } =
      await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
        input: {
          model: "session",
          where: [{ field: "userId", value: user.authUserId }],
        },
        paginationOpts: { cursor, numItems: 100 },
      });
    deleted += result.count ?? 0;
    if (result.isDone !== false || !result.continueCursor) break;
    cursor = result.continueCursor;
  }
  return deleted;
}
