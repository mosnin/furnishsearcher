import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { isAccountBlocked } from "./auth";

const MAX_TITLE = 200;
const MAX_BODY = 1000;

export type NotificationInput = {
  userId: Id<"users">;
  /** Short machine name, for example "booking_offer" or "message". */
  kind: string;
  title: string;
  body?: string;
  /** In-app path starting with "/". Anything else is dropped. */
  href?: string;
  /**
   * Coalescing key. When the user still has an unread notification with the
   * same key, that row is refreshed instead of adding another (for example one
   * row per conversation: `message:${conversationId}`).
   */
  groupKey?: string;
};

/** A same-site path: "/x", never "//host" or "/\\host". */
export function safeHref(href: string | undefined) {
  if (!href) return undefined;
  return /^\/(?![/\\])/.test(href) && !/[\r\n]/.test(href) ? href : undefined;
}

/**
 * Writes an in-app notification inside the caller's transaction (00-plan
 * section 5). Each area calls it from its own mutations; area D reads the rows.
 * Returns the row id, or null when the recipient no longer exists or is
 * blocked (offboarded or suspended).
 */
export async function notify(
  ctx: MutationCtx,
  input: NotificationInput,
): Promise<Id<"notifications"> | null> {
  const user = await ctx.db.get(input.userId);
  if (!user || isAccountBlocked(user)) return null;
  const title = input.title.trim().slice(0, MAX_TITLE);
  if (!input.kind || !title)
    throw new Error("notify needs a kind and a non-empty title.");
  const body = input.body?.trim().slice(0, MAX_BODY) || undefined;
  const href = safeHref(input.href);
  const now = Date.now();
  const fields = {
    kind: input.kind,
    title,
    body,
    href,
    createdAt: now,
  };
  if (input.groupKey) {
    const existing = await ctx.db
      .query("notifications")
      .withIndex("by_user_group", (q) =>
        q
          .eq("userId", input.userId)
          .eq("groupKey", input.groupKey)
          .eq("read", false),
      )
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, fields);
      return existing._id;
    }
  }
  return ctx.db.insert("notifications", {
    userId: input.userId,
    ...fields,
    read: false,
    ...(input.groupKey ? { groupKey: input.groupKey } : {}),
  });
}

/**
 * Marks the user's unread notification with this `groupKey` read, for example
 * when they open the conversation it points to. A no-op when there is none.
 */
export async function markGroupRead(
  ctx: MutationCtx,
  userId: Id<"users">,
  groupKey: string,
): Promise<void> {
  const unread = await ctx.db
    .query("notifications")
    .withIndex("by_user_group", (q) =>
      q.eq("userId", userId).eq("groupKey", groupKey).eq("read", false),
    )
    .first();
  if (unread) await ctx.db.patch(unread._id, { read: true });
}
