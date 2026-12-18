import { v } from "convex/values";
import { internalAction } from "./_generated/server";

/**
 * Ably fan-out (ADR-005). Convex stays the write path; after a message commits
 * the mutation schedules internal.realtime.publish. Without ABLY_API_KEY this
 * is a no-op and clients rely on Convex reactivity.
 */

export const CHANNEL_PREFIX = "conversation:";

export function conversationChannel(conversationId: string) {
  return `${CHANNEL_PREFIX}${conversationId}`;
}

export function ablyEnabled() {
  return !!process.env.ABLY_API_KEY;
}

export const publish = internalAction({
  args: {
    conversationId: v.id("conversations"),
    event: v.string(),
    data: v.any(),
  },
  handler: async (_ctx, args) => {
    const key = process.env.ABLY_API_KEY;
    if (!key) return { published: false };
    const channel = encodeURIComponent(conversationChannel(args.conversationId));
    try {
      const res = await fetch(`https://rest.ably.io/channels/${channel}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${btoa(key)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: args.event, data: args.data }),
      });
      if (!res.ok) {
        console.error(`[realtime] Ably ${res.status}: ${(await res.text()).slice(0, 200)}`);
        return { published: false };
      }
      return { published: true };
    } catch (err) {
      console.error("[realtime] Ably publish failed", err instanceof Error ? err.message : err);
      return { published: false };
    }
  },
});
