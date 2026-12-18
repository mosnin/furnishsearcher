import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

const MAX_DETAIL = 2000;

export type AuditEntry = {
  /** The acting user; omit for system actions (crons, webhooks). */
  actorId?: Id<"users">;
  /** Dotted verb, for example "user.suspend", "listing.reject", "role.change". */
  action: string;
  /** Table or kind of the target, for example "users" or "listings". */
  targetType: string;
  targetId: string;
  /** Free text or a small object (stored as JSON), cut to 2000 characters. */
  detail?: string | Record<string, unknown>;
};

/**
 * Appends one row to `auditLog` inside the caller's transaction, so the record
 * exists exactly when the privileged change commits (00-plan section 5).
 */
export async function audit(
  ctx: MutationCtx,
  entry: AuditEntry,
): Promise<Id<"auditLog">> {
  if (!entry.action || !entry.targetType || !entry.targetId)
    throw new Error("audit needs an action, a targetType and a targetId.");
  const detail =
    entry.detail === undefined
      ? undefined
      : (typeof entry.detail === "string"
          ? entry.detail
          : JSON.stringify(entry.detail)
        ).slice(0, MAX_DETAIL);
  return ctx.db.insert("auditLog", {
    ...(entry.actorId ? { actorId: entry.actorId } : {}),
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    ...(detail !== undefined ? { detail } : {}),
    createdAt: Date.now(),
  });
}
