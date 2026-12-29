import type { MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { isRemoved } from "./auth";
import { currentAuthUser } from "./authUsers";
import { userError } from "./errors";
export function canTravel(user: Pick<Doc<"users">, "role" | "activeMode">) {
  return user.role === "tenant" || (user.role === "landlord" && user.activeMode !== undefined);
}

export async function requireLiveSession(ctx: MutationCtx, caller: Doc<"users">) {
  const authUser = await currentAuthUser(ctx);
  if (!authUser || !caller.authUserId || authUser._id !== caller.authUserId)
    throw userError("Your sign-in expired. Log in again.");
}

export async function applyAccountRole(
  ctx: MutationCtx,
  caller: Doc<"users">,
  userId: Id<"users">,
  role: Doc<"users">["role"],
) {
  const target = await ctx.db.get(userId);
  if (
    !target ||
    (await isRemoved(ctx, target))
  )
    throw userError("This account is no longer available.");
  if (
    caller.role !== "admin" &&
    (caller._id !== userId ||
      target.accountTypePending !== true ||
      role === "admin")
  )
    throw userError(
      "Only a platform admin can change an established account type.",
    );
  if (caller.role === "admin" && caller._id === userId && role !== "admin")
    throw userError(
      "Another platform admin must change your admin account type.",
    );
  // Role changes need a live sign-in session, not only an unexpired token, so a
  // revoked session (sign-out elsewhere, revokeAuthSessions) cannot change roles in
  // the up-to-15-minute JWT window (02 section 4.2).
  await requireLiveSession(ctx, caller);
  await ctx.db.patch(userId, {
    role,
    activeMode: undefined,
    accountTypePending: false,
    accountTypeSelectedAt: Date.now(),
    accountTypeChangedBy: caller._id,
  });
  return target;
}
