import { v } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { notificationDoc } from "./validators/notifications";
import { emptyPage, notAvailable } from "./lib/stubs";

/**
 * In-app notifications for the signed-in user (area D). Rows are written by
 * `convex/lib/notify.ts`. Phase 1B stub: final signatures, no behaviour yet.
 */

/** The caller's notifications, newest first. */
export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(notificationDoc),
  handler: async () => ({ ...emptyPage, page: [] }),
});

/** Unread count for the badge, capped (the UI renders "99+"). */
export const unreadCount = query({
  args: {},
  returns: v.number(),
  handler: async () => 0,
});

export const markRead = mutation({
  args: { id: v.id("notifications") },
  returns: v.null(),
  handler: async () => notAvailable(),
});

/** Marks a bounded batch read; call again while `more` is true. */
export const markAllRead = mutation({
  args: {},
  returns: v.object({ marked: v.number(), more: v.boolean() }),
  handler: async () => notAvailable(),
});
