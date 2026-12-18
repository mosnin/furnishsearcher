import type { ConversationPresence } from "@/lib/realtime";

/**
 * Typing dots and the online dot for an open conversation. Both render only
 * from real Ably presence (`status: "live"`); with realtime off they render
 * nothing at all, never a placeholder or a guessed state.
 */
export function TypingIndicator({
  presence,
  name,
}: {
  presence: ConversationPresence;
  name: string;
}) {
  if (presence.status !== "live" || !presence.otherTyping) return null;
  return (
    <div className="ds-thread-row" data-from="them">
      <div className="ds-typing" role="status">
        <span className="sr-only">{name} is typing</span>
        <span className="ds-typing-dot" aria-hidden="true" />
        <span className="ds-typing-dot" aria-hidden="true" />
        <span className="ds-typing-dot" aria-hidden="true" />
      </div>
    </div>
  );
}

export function PresenceDot({ presence }: { presence: ConversationPresence }) {
  if (presence.status !== "live" || !presence.otherOnline) return null;
  return (
    <span className="ds-presence" title="Has this conversation open">
      <span className="ds-presence-dot" aria-hidden="true" />
      Online
    </span>
  );
}
