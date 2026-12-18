import { v } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { notificationDoc } from "./validators/notifications";
import { emptyPage } from "./lib/stubs";
import { findActiveUser, requireUser } from "./lib/auth";
import { userError } from "./lib/errors";

/**
 * In-app notifications for the signed-in user (area D). Rows are written only by
 * `convex/lib/notify.ts`; this module reads them and marks them read.
 *
 * Every function is owner-only: rows are read through the user's own index and a
 * row id from another account answers "not found". Every read and write is
 * bounded, so a user with a large backlog cannot make one call scan it all.
 */

/** Largest page `list` returns, whatever the client asks for. */
export const MAX_PAGE = 50;
/** The badge count stops here; the UI shows "99+" above 99. */
export const UNREAD_CAP = 100;
/** Rows `markAllRead` changes per call. The client calls again while `more`. */
export const MARK_ALL_BATCH = 200;

/**
 * The caller's app user for read paths, or null when signed out, not yet set
 * up, suspended or removed. The bell sits in shared chrome (public navbar,
 * dashboard bar), so reads answer empty instead of throwing into the page.
 */
async function reader(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return findActiveUser(ctx, identity.subject);
}

/** The caller's notifications, newest first. `unreadOnly` limits to unread rows. */
export const list = query({
  args: {
    paginationOpts: paginationOptsValidator,
    unreadOnly: v.optional(v.boolean()),
  },
  returns: paginationResultValidator(notificationDoc),
  handler: async (ctx, { paginationOpts, unreadOnly }) => {
    const user = await reader(ctx);
    if (!user) return { ...emptyPage, page: [] };
    const opts = {
      ...paginationOpts,
      numItems: Math.max(1, Math.min(MAX_PAGE, Math.floor(paginationOpts.numItems))),
    };
    const rows = unreadOnly
      ? ctx.db
          .query("notifications")
          .withIndex("by_user_read_created", (q) =>
            q.eq("userId", user._id).eq("read", false),
          )
      : ctx.db
          .query("notifications")
          .withIndex("by_user_created", (q) => q.eq("userId", user._id));
    return rows.order("desc").paginate(opts);
  },
});

/** Unread count for the badge, capped at `UNREAD_CAP` (the UI renders "99+"). */
export const unreadCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const user = await reader(ctx);
    if (!user) return 0;
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read_created", (q) =>
        q.eq("userId", user._id).eq("read", false),
      )
      .take(UNREAD_CAP);
    return unread.length;
  },
});

/** Marks one of the caller's notifications read. Idempotent. */
export const markRead = mutation({
  args: { id: v.id("notifications") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx);
    const row = await ctx.db.get(id);
    // Another account's row answers exactly like a missing one.
    if (!row || row.userId !== user._id)
      throw userError("This notification is no longer available.");
    if (!row.read) await ctx.db.patch(id, { read: true });
    return null;
  },
});

/** Marks a bounded batch read; call again while `more` is true. */
export const markAllRead = mutation({
  args: {},
  returns: v.object({ marked: v.number(), more: v.boolean() }),
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read_created", (q) =>
        q.eq("userId", user._id).eq("read", false),
      )
      .order("desc")
      .take(MARK_ALL_BATCH + 1);
    const batch = unread.slice(0, MARK_ALL_BATCH);
    for (const row of batch) await ctx.db.patch(row._id, { read: true });
    return { marked: batch.length, more: unread.length > MARK_ALL_BATCH };
  },
});
