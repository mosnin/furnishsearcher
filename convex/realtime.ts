import { v } from "convex/values";
import { internalAction, query } from "./_generated/server";
import { findActiveUser } from "./lib/auth";
import { blockState, isParticipant } from "./lib/messageAccess";

/**
 * Ably realtime (area C). Convex stays the only write path and the source of
 * truth for messages. Ably adds what Convex cannot: presence (who has the
 * conversation open) and typing, both carried as presence data, plus a server
 * ping after a message or read commits.
 *
 * Without ABLY_API_KEY nothing is published, the token route answers 503 and
 * the inbox renders no presence or typing UI at all (no fake data).
 *
 * The key must be set in two places: on the Convex deployment (server pings,
 * this file) and in the Next.js environment (token route).
 */

export const conversationChannel = (conversationId: string) =>
  `conversation:${conversationId}`;

/** True when the Convex deployment can publish to Ably. */
export const ablyEnabled = (env: Record<string, string | undefined> = process.env) =>
  !!env.ABLY_API_KEY;

const ABLY_REST = "https://rest.ably.io";

/**
 * Publishes one server event on a conversation channel. Best effort: a failure
 * is logged and reported as `published: false`, never thrown, because Convex
 * already committed the change that clients read reactively.
 */
export const publish = internalAction({
  args: {
    conversationId: v.id("conversations"),
    event: v.string(),
    data: v.any(),
  },
  returns: v.object({ published: v.boolean() }),
  handler: async (_ctx, args) => {
    const key = process.env.ABLY_API_KEY;
    if (!key) return { published: false };
    const channel = encodeURIComponent(conversationChannel(args.conversationId));
    try {
      const response = await fetch(`${ABLY_REST}/channels/${channel}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${btoa(key)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: args.event, data: args.data }),
      });
      if (!response.ok) {
        console.error(`[realtime] Ably answered ${response.status}`);
        return { published: false };
      }
      return { published: true };
    } catch (error) {
      console.error(
        "[realtime] Ably publish failed",
        error instanceof Error ? error.message : "unknown error",
      );
      return { published: false };
    }
  },
});

/**
 * What the token route (`app/api/realtime/token`) may grant the caller for one
 * conversation: their client id (the app user id, so the other participant can
 * recognise their presence) and that conversation's channel. Null when signed
 * out, suspended, not a participant, or when either side has blocked the other,
 * so presence never crosses a block.
 */
export const capability = query({
  // Optional only so the argument-free call of the Phase 1B stub stays valid;
  // without a conversation there is nothing to grant.
  args: { conversationId: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({
      clientId: v.string(),
      channel: v.string(),
      otherUserId: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !args.conversationId) return null;
    const user = await findActiveUser(ctx, identity.subject);
    if (!user) return null;
    const id = ctx.db.normalizeId("conversations", args.conversationId);
    const conv = id ? await ctx.db.get(id) : null;
    if (!conv || !isParticipant(conv, user._id)) return null;
    const other = conv.tenantId === user._id ? conv.landlordId : conv.tenantId;
    if ((await blockState(ctx, user._id, other)).cannotMessage) return null;
    return {
      clientId: user._id,
      channel: conversationChannel(conv._id),
      otherUserId: other,
    };
  },
});
