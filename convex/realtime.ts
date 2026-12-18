import { v } from "convex/values";
import { internalAction, query } from "./_generated/server";

/**
 * Ably realtime (area C). Convex stays the write path: after a message commits,
 * the mutation schedules `internal.realtime.publish`. Without ABLY_API_KEY
 * nothing is published and clients rely on Convex reactivity; no typing or
 * presence UI renders. Phase 1B stub.
 */

export const conversationChannel = (conversationId: string) =>
  `conversation:${conversationId}`;

export const publish = internalAction({
  args: {
    conversationId: v.id("conversations"),
    event: v.string(),
    data: v.any(),
  },
  returns: v.object({ published: v.boolean() }),
  handler: async () => ({ published: false }),
});

/**
 * What the token route (`app/api/realtime/token`) may grant the caller: their
 * client id and the channels of their own conversations. Null when signed out
 * or when realtime is off.
 */
export const capability = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ clientId: v.string(), channels: v.array(v.string()) }),
  ),
  handler: async () => null,
});
