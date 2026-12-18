import { v } from "convex/values";

// Owned by area D (00-plan section 5). Rows are written only through
// `convex/lib/notify.ts`.

export const notificationFields = {
  userId: v.id("users"),
  // Short machine name, for example "booking_offer", "message", "listing_approved".
  kind: v.string(),
  title: v.string(),
  body: v.optional(v.string()),
  // In-app path, always starting with "/".
  href: v.optional(v.string()),
  read: v.boolean(),
  createdAt: v.number(),
  // Optional coalescing key: an unread notification with the same key is
  // updated instead of adding a new row (for example one row per conversation).
  groupKey: v.optional(v.string()),
};

export const notificationDoc = v.object({
  _id: v.id("notifications"),
  _creationTime: v.number(),
  ...notificationFields,
});
