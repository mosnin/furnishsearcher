import type { MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { isOffboarded } from "./auth";

/**
 * Marks an account offboarded (its owner deleted the sign-in account) and schedules
 * the cleanup: listings unpublish through publication.reconcileOwner and open housing
 * requests close. The row stays as a tombstone so IDs, threads and history survive.
 * Idempotent: an already-offboarded row is left alone unless `repair` is set.
 */
export async function offboardNativeUser(
  ctx: MutationCtx,
  user: Doc<"users">,
  offboardedAt: number,
  repair = false,
) {
  if (user.offboardedAt !== undefined && !repair) return;
  if (user.offboardedAt === undefined)
    await ctx.db.patch(user._id, {
      offboardedAt,
      // Contact proofs die with the sign-in account.
      messageEmailsEnabled: false,
      notificationEmail: undefined,
      notificationEmailVerifiedAt: undefined,
      notificationEmailExpiresAt: undefined,
      notificationEmailMode: undefined,
      notificationEmailRevision: (user.notificationEmailRevision ?? 0) + 1,
      phoneVerified: false,
      phoneVerificationSource: undefined,
      phoneVerificationMode: undefined,
      phoneVerifiedAt: undefined,
      phoneVerificationExpiresAt: undefined,
      listingPhoneConsent: undefined,
      phoneRevision: (user.phoneRevision ?? 0) + 1,
    });
  await ctx.scheduler.runAfter(0, internal.publication.reconcileOwner, {
    userId: user._id,
    cursor: null,
  });
  await ctx.scheduler.runAfter(0, internal.accountOffboarding.closeRequests, {
    userId: user._id,
    cursor: null,
  });
}

export { isOffboarded };
