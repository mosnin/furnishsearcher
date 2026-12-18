import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { getCurrentUser, publicUser, requireUser } from "./lib/auth";
import { rateLimit } from "./lib/rateLimit";
import { notify } from "./lib/notify";
import { cleanText, conversationLink, listingCard } from "./lib/bookingRules";
import {
  getOrCreateConversation,
  isParticipant,
  messageKey,
  migrateConversationKey,
  otherParty,
  postMessage,
} from "./lib/conversations";

const MAX_MESSAGE = 4000;
const EMAIL_THROTTLE_MS = 15 * 60 * 1000;
const INBOX_LIMIT = 50;

/** Notify the receiver in-app always; email at most once per conversation per 15 minutes. */
async function notifyNewMessage(
  ctx: MutationCtx,
  conv: Doc<"conversations">,
  sender: Doc<"users">,
  receiverId: Id<"users">,
  content: string
) {
  const link = conversationLink(conv._id);
  const since = Date.now() - EMAIL_THROTTLE_MS;
  const recent = await ctx.db
    .query("notifications")
    .withIndex("by_user", (q) => q.eq("userId", receiverId).gte("createdAt", since))
    .take(100);
  const recentlyNotified = recent.some((n) => n.type === "message" && n.link === link);
  const listing = await ctx.db.get(conv.listingId);
  const senderName = publicUser(sender)?.name ?? "Someone";
  const preview = content.length > 200 ? `${content.slice(0, 197)}...` : content;
  await notify(ctx, receiverId, {
    type: "message",
    title: `New message from ${senderName}`,
    body: preview,
    link,
    email: recentlyNotified
      ? undefined
      : {
          subject: `New message from ${senderName}${listing ? ` about ${listing.title.slice(0, 80)}` : ""}`,
          paragraphs: [preview, "Reply on the site to keep your conversation and any booking in one place."],
          ctaLabel: "Reply",
        },
  });
}

async function loadParticipantConversation(ctx: QueryCtx | MutationCtx, conversationId: Id<"conversations">, userId: Id<"users">) {
  const conv = await ctx.db.get(conversationId);
  if (!conv || !isParticipant(conv, userId)) throw new Error("Conversation not found");
  return conv;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

/** Guest starts (or continues) a conversation with the host of a listing. */
export const startConversation = mutation({
  args: { listingId: v.id("listings"), content: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const content = cleanText(args.content, "Message", MAX_MESSAGE);
    const listing = await ctx.db.get(args.listingId);
    if (!listing || listing.status !== "active") throw new Error("Listing not found");
    if (listing.landlordId === user._id) throw new Error("You cannot message yourself about your own listing.");
    await rateLimit(ctx, `msg:${user._id}`, 30, 60_000);
    await rateLimit(ctx, `conv-start:${user._id}`, 20, 60 * 60_000);
    const conv = await getOrCreateConversation(ctx, listing, user._id);
    const { messageId, receiverId } = await postMessage(ctx, conv, { senderId: user._id, content });
    await notifyNewMessage(ctx, conv, user, receiverId, content);
    return { conversationId: conv._id, messageId };
  },
});

/** Send a text message in an existing conversation (participants only). */
export const send = mutation({
  args: { conversationId: v.id("conversations"), content: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const content = cleanText(args.content, "Message", MAX_MESSAGE);
    let conv = await loadParticipantConversation(ctx, args.conversationId, user._id);
    await rateLimit(ctx, `msg:${user._id}`, 30, 60_000);
    if (!conv.conversationKey) {
      const done = await migrateConversationKey(ctx, conv);
      if (!done) {
        await ctx.scheduler.runAfter(0, internal.messages.backfillConversationKeys, { conversationId: conv._id });
      }
      conv = (await ctx.db.get(conv._id))!;
    }
    const { messageId, receiverId } = await postMessage(ctx, conv, { senderId: user._id, content });
    await notifyNewMessage(ctx, conv, user, receiverId, content);
    return { messageId };
  },
});

/** Landlord responds to an open tenant housing request, opening a conversation. */
export const startFromHousingRequest = mutation({
  args: {
    requestId: v.id("housingRequests"),
    listingId: v.optional(v.id("listings")),
    content: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (user.role !== "landlord" && user.role !== "admin") throw new Error("Only hosts can respond to housing requests.");
    const content = cleanText(args.content, "Message", MAX_MESSAGE);
    const request = await ctx.db.get(args.requestId);
    if (!request || request.status !== "open") throw new Error("This housing request is no longer open.");
    if (request.userId === user._id) throw new Error("You cannot respond to your own request.");
    let listing: Doc<"listings"> | null = null;
    if (args.listingId) {
      listing = await ctx.db.get(args.listingId);
      if (!listing || listing.landlordId !== user._id) throw new Error("Listing not found");
    } else {
      listing = await ctx.db
        .query("listings")
        .withIndex("by_landlord_status", (q) => q.eq("landlordId", user._id).eq("status", "active"))
        .first();
      if (!listing) throw new Error("Publish a listing before responding to requests.");
    }
    if (listing.status !== "active") throw new Error("Only active listings can be offered.");
    await rateLimit(ctx, `msg:${user._id}`, 30, 60_000);
    await rateLimit(ctx, `hr-respond:${user._id}`, 30, 60 * 60_000);
    const conv = await getOrCreateConversation(ctx, listing, request.userId);
    const { messageId, receiverId } = await postMessage(ctx, conv, { senderId: user._id, content });
    await notifyNewMessage(ctx, conv, user, receiverId, content);
    return { conversationId: conv._id, messageId };
  },
});

export const markRead = mutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const conv = await loadParticipantConversation(ctx, args.conversationId, user._id);
    const isTenant = conv.tenantId === user._id;
    if (isTenant ? !conv.tenantRead : !conv.landlordRead) {
      await ctx.db.patch(conv._id, isTenant ? { tenantRead: true } : { landlordRead: true });
    }
    // Filter on receiver inside the query so the caller's own unread outgoing
    // messages cannot fill the batch and starve their incoming ones.
    const unread = await ctx.db
      .query("messages")
      .withIndex("by_conversation_read", (q) => q.eq("conversationId", messageKey(conv)).eq("read", false))
      .filter((q) => q.eq(q.field("receiverId"), user._id))
      .take(200);
    for (const m of unread) await ctx.db.patch(m._id, { read: true });
    return { marked: unread.length };
  },
});

export const archive = mutation({
  args: { conversationId: v.id("conversations"), archived: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const conv = await loadParticipantConversation(ctx, args.conversationId, user._id);
    const value = args.archived ?? true;
    await ctx.db.patch(conv._id, conv.tenantId === user._id ? { tenantArchived: value } : { landlordArchived: value });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

async function recentConversations(
  ctx: QueryCtx,
  userId: Id<"users">,
  limit: number,
  archived?: boolean
) {
  // When `archived` is set, filter inside the index scan (before take) so the
  // Archived view is not cut short by a window of mostly unarchived rows.
  let tenantQ = ctx.db
    .query("conversations")
    .withIndex("by_tenant_last", (q) => q.eq("tenantId", userId))
    .order("desc");
  let landlordQ = ctx.db
    .query("conversations")
    .withIndex("by_landlord_last", (q) => q.eq("landlordId", userId))
    .order("desc");
  if (archived !== undefined) {
    tenantQ = tenantQ.filter((q) =>
      archived ? q.eq(q.field("tenantArchived"), true) : q.neq(q.field("tenantArchived"), true)
    );
    landlordQ = landlordQ.filter((q) =>
      archived ? q.eq(q.field("landlordArchived"), true) : q.neq(q.field("landlordArchived"), true)
    );
  }
  const [asTenant, asLandlord] = await Promise.all([tenantQ.take(limit), landlordQ.take(limit)]);
  const seen = new Set<string>();
  return [...asTenant, ...asLandlord]
    .filter((c) => (seen.has(c._id) ? false : (seen.add(c._id), true)))
    .sort((a, b) => b.lastMessageAt - a.lastMessageAt)
    .slice(0, limit);
}

async function bookingSummary(ctx: QueryCtx, bookingId: Id<"bookings"> | undefined) {
  if (!bookingId) return null;
  const b = await ctx.db.get(bookingId);
  if (!b) return null;
  return {
    _id: b._id,
    status: b.status,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    monthlyRate: b.monthlyRate,
    totalEstimate: b.totalEstimate,
    expiresAt: b.expiresAt,
  };
}

async function conversationView(ctx: QueryCtx, conv: Doc<"conversations">, me: Id<"users">) {
  const isTenant = conv.tenantId === me;
  const [listing, other, booking] = await Promise.all([
    ctx.db.get(conv.listingId),
    ctx.db.get(otherParty(conv, me)),
    bookingSummary(ctx, conv.activeBookingId),
  ]);
  return {
    _id: conv._id,
    listingId: conv.listingId,
    myRole: isTenant ? ("guest" as const) : ("host" as const),
    lastMessage: conv.lastMessage,
    lastMessageAt: conv.lastMessageAt,
    lastSenderId: conv.lastSenderId,
    unread: isTenant ? !conv.tenantRead : !conv.landlordRead,
    archived: (isTenant ? conv.tenantArchived : conv.landlordArchived) ?? false,
    listing: listingCard(listing),
    otherUser: publicUser(other),
    activeBooking: booking,
  };
}

/** Caller's inbox (both roles merged), newest first, bounded to 50. */
export const list = query({
  args: { archived: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const wantArchived = args.archived ?? false;
    const convs = await recentConversations(ctx, user._id, INBOX_LIMIT, wantArchived);
    const views = await Promise.all(convs.map((c) => conversationView(ctx, c, user._id)));
    return views.filter((c) => c.archived === wantArchived);
  },
});

/** Single conversation header (participants only). */
export const get = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const conv = await ctx.db.get(args.conversationId);
    if (!conv || !isParticipant(conv, user._id)) return null;
    return await conversationView(ctx, conv, user._id);
  },
});

/** Messages in a conversation, newest first (participants only). */
export const getMessages = query({
  args: { conversationId: v.id("conversations"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const conv = user ? await ctx.db.get(args.conversationId) : null;
    if (!user || !conv || !isParticipant(conv, user._id)) {
      return { page: [], isDone: true, continueCursor: "" };
    }
    const result = await ctx.db
      .query("messages")
      .withIndex("by_conversation", (q) => q.eq("conversationId", messageKey(conv)))
      .order("desc")
      .paginate(args.paginationOpts);
    return {
      ...result,
      page: result.page.map((m) => ({
        _id: m._id,
        senderId: m.senderId,
        content: m.content,
        createdAt: m.createdAt,
        read: m.read,
        kind: m.kind ?? "text",
        bookingId: m.bookingId,
        mine: m.senderId === user._id,
      })),
    };
  },
});

/** Unread messages for the caller (capped at 100). */
export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return 0;
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_receiver_read", (q) => q.eq("receiverId", user._id).eq("read", false))
      .take(100);
    return rows.length;
  },
});

/** Caller's 100 most recent conversation ids (for realtime channel subscription). */
export const myConversationIds = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.suspended) return { userId: null, conversationIds: [] as Id<"conversations">[] };
    const convs = await recentConversations(ctx, user._id, 100);
    return { userId: user._id, conversationIds: convs.map((c) => c._id) };
  },
});

export const myConversationIdsByClerk = internalQuery({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .unique();
    if (!user || user.suspended) return { userId: null, conversationIds: [] as Id<"conversations">[] };
    const convs = await recentConversations(ctx, user._id, 100);
    return { userId: user._id, conversationIds: convs.map((c) => c._id) };
  },
});

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

/**
 * Backfill conversations.conversationKey and move legacy messages onto it.
 * Pass conversationId to finish one conversation; otherwise walks all rows
 * in pages of 25 and reschedules itself until done.
 */
export const backfillConversationKeys = internalMutation({
  args: { conversationId: v.optional(v.id("conversations")), cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, args) => {
    if (args.conversationId) {
      const conv = await ctx.db.get(args.conversationId);
      if (!conv) return { done: true };
      const done = await migrateConversationKey(ctx, conv);
      if (!done) await ctx.scheduler.runAfter(0, internal.messages.backfillConversationKeys, { conversationId: conv._id });
      return { done };
    }
    const page = await ctx.db.query("conversations").paginate({ numItems: 25, cursor: args.cursor ?? null });
    let migrated = 0;
    for (const conv of page.page) {
      if (conv.conversationKey) continue;
      const done = await migrateConversationKey(ctx, conv);
      if (!done) await ctx.scheduler.runAfter(0, internal.messages.backfillConversationKeys, { conversationId: conv._id });
      migrated++;
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.messages.backfillConversationKeys, { cursor: page.continueCursor });
    }
    return { migrated, done: page.isDone };
  },
});
