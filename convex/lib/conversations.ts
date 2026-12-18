import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";

/**
 * Conversation model shared by messages.ts and bookings.ts.
 *
 * One conversation per (listing, tenant). conversations.conversationKey =
 * `${listingId}:${tenantId}` and messages.conversationId stores that key.
 * Legacy rows (pre-key) used `${sortedUserA}_${sortedUserB}_${listingId}`;
 * messageKey() reads either, and ensureKey() migrates a row on first write.
 */

export function conversationKey(listingId: Id<"listings">, tenantId: Id<"users">) {
  return `${listingId}:${tenantId}`;
}

export function legacyConversationId(conv: Pick<Doc<"conversations">, "tenantId" | "landlordId" | "listingId">) {
  const [a, b] = [conv.tenantId as string, conv.landlordId as string].sort();
  return `${a}_${b}_${conv.listingId}`;
}

/** The string stored in messages.conversationId for this conversation. */
export function messageKey(conv: Doc<"conversations">) {
  return conv.conversationKey ?? legacyConversationId(conv);
}

export const MIGRATE_BATCH = 500;

/** Moves a legacy conversation's messages onto the new key. Returns true when fully migrated. */
export async function migrateConversationKey(ctx: MutationCtx, conv: Doc<"conversations">): Promise<boolean> {
  if (conv.conversationKey) return true;
  const key = conversationKey(conv.listingId, conv.tenantId);
  const legacy = legacyConversationId(conv);
  const batch = await ctx.db
    .query("messages")
    .withIndex("by_conversation", (q) => q.eq("conversationId", legacy))
    .take(MIGRATE_BATCH);
  for (const m of batch) await ctx.db.patch(m._id, { conversationId: key });
  if (batch.length < MIGRATE_BATCH) {
    await ctx.db.patch(conv._id, { conversationKey: key });
    return true;
  }
  return false;
}

export function isParticipant(conv: Doc<"conversations">, userId: Id<"users">) {
  return conv.tenantId === userId || conv.landlordId === userId;
}

export function otherParty(conv: Doc<"conversations">, userId: Id<"users">) {
  return conv.tenantId === userId ? conv.landlordId : conv.tenantId;
}

export async function findConversation(ctx: QueryCtx | MutationCtx, listingId: Id<"listings">, tenantId: Id<"users">) {
  const byKey = await ctx.db
    .query("conversations")
    .withIndex("by_key", (q) => q.eq("conversationKey", conversationKey(listingId, tenantId)))
    .first();
  if (byKey) return byKey;
  return await ctx.db
    .query("conversations")
    .withIndex("by_listing_tenant", (q) => q.eq("listingId", listingId).eq("tenantId", tenantId))
    .first();
}

/** Finds or creates the conversation for (listing, tenant); landlord comes from the listing. */
export async function getOrCreateConversation(ctx: MutationCtx, listing: Doc<"listings">, tenantId: Id<"users">) {
  if (listing.landlordId === tenantId) throw new Error("You cannot message yourself about your own listing.");
  const existing = await findConversation(ctx, listing._id, tenantId);
  if (existing) {
    const done = await migrateConversationKey(ctx, existing);
    if (!done) {
      await ctx.scheduler.runAfter(0, internal.messages.backfillConversationKeys, { conversationId: existing._id });
    }
    return (await ctx.db.get(existing._id))!;
  }
  const id = await ctx.db.insert("conversations", {
    listingId: listing._id,
    tenantId,
    landlordId: listing.landlordId,
    lastMessage: "",
    lastMessageAt: Date.now(),
    tenantRead: true,
    landlordRead: true,
    conversationKey: conversationKey(listing._id, tenantId),
  });
  return (await ctx.db.get(id))!;
}

/**
 * Inserts a message, updates conversation summary + unread flags, and fans out
 * to Ably (no-op without ABLY_API_KEY). Does not notify; callers decide.
 */
export async function postMessage(
  ctx: MutationCtx,
  conv: Doc<"conversations">,
  m: {
    senderId: Id<"users">;
    content: string;
    kind?: "text" | "system";
    bookingId?: Id<"bookings">;
  }
) {
  const now = Date.now();
  const receiverId = otherParty(conv, m.senderId);
  const kind = m.kind ?? "text";
  const messageId = await ctx.db.insert("messages", {
    conversationId: messageKey(conv),
    senderId: m.senderId,
    receiverId,
    listingId: conv.listingId,
    content: m.content,
    read: false,
    createdAt: now,
    kind,
    bookingId: m.bookingId,
  });
  const senderIsTenant = conv.tenantId === m.senderId;
  const senderIsLandlord = conv.landlordId === m.senderId;
  await ctx.db.patch(conv._id, {
    lastMessage: m.content.slice(0, 200),
    lastMessageAt: now,
    lastSenderId: m.senderId,
    // A non-participant sender (admin cancel) leaves both sides unread.
    tenantRead: senderIsTenant,
    landlordRead: senderIsLandlord,
    tenantArchived: false,
    landlordArchived: false,
    ...(m.bookingId ? { activeBookingId: m.bookingId } : {}),
  });
  await ctx.scheduler.runAfter(0, internal.realtime.publish, {
    conversationId: conv._id,
    event: "message",
    data: { messageId, senderId: m.senderId, kind, createdAt: now },
  });
  return { messageId, receiverId };
}
