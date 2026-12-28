"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { previewOnly } from "./preview-services";
import type * as Ably from "ably";

/**
 * Optional Ably presence and typing for one open conversation (area C).
 *
 * Convex reactive queries stay the source of truth for messages and read state.
 * This hook adds only what Convex does not have: whether the other participant
 * has the conversation open, and whether they are typing. Both travel as Ably
 * presence data, so the token never needs publish rights.
 *
 * Without realtime (the token route answers 503 because ABLY_API_KEY is unset)
 * the hook reports `status: "off"` and callers render nothing: no dot, no dots.
 * The Ably bundle is imported only after the token route proves realtime is on.
 */

const TOKEN_URL = "/api/realtime/token";
/** A typing flag older than this is treated as stale (a closed tab, lost network). */
export const TYPING_TTL_MS = 8_000;
/** Local typing turns itself off this long after the last keystroke. */
export const TYPING_IDLE_MS = 4_000;
/** While typing continues, the flag is refreshed at most this often. */
const TYPING_REFRESH_MS = 3_000;
/** After a failure other than 503, wait this long before asking again. */
const RETRY_MS = 60_000;

export type PresenceStatus = "off" | "connecting" | "live";
export type ConversationPresence = {
  status: PresenceStatus;
  otherOnline: boolean;
  otherTyping: boolean;
};
export type PresenceMember = { clientId: string; data?: unknown };

const OFF: ConversationPresence = {
  status: "off",
  otherOnline: false,
  otherTyping: false,
};

/**
 * What the presence set says about the other participant. Pure, so the rules
 * are tested without a network: online means present on the channel; typing
 * needs a fresh `{ typing: true, at }` flag from that same client id.
 */
export function presenceView(
  members: PresenceMember[],
  otherUserId: string,
  now: number,
): Pick<ConversationPresence, "otherOnline" | "otherTyping"> {
  const theirs = members.filter((m) => m.clientId === otherUserId);
  const otherTyping = theirs.some((m) => {
    const data = m.data as { typing?: unknown; at?: unknown } | undefined;
    return (
      data?.typing === true &&
      typeof data.at === "number" &&
      now - data.at < TYPING_TTL_MS &&
      data.at - now < TYPING_TTL_MS
    );
  });
  return { otherOnline: theirs.length > 0, otherTyping };
}

type Grant = {
  tokenRequest: Ably.TokenRequest;
  channel: string;
  clientId: string;
  otherUserId: string;
};
type Probe =
  | { kind: "ok"; grant: Grant }
  | { kind: "disabled" }
  | { kind: "error" };

let disabledForPage = false;
let lastFailureAt = 0;

async function requestGrant(conversationId: string): Promise<Probe> {
  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId }),
    });
    if (res.status === 503) return { kind: "disabled" };
    if (!res.ok) return { kind: "error" };
    const grant = (await res.json()) as Grant;
    return grant?.tokenRequest && grant.channel && grant.otherUserId
      ? { kind: "ok", grant }
      : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}

/**
 * Presence for `conversationId`, and `setTyping(active)` to report the local
 * user's typing. Call `setTyping(true)` on each edit of a non-empty draft and
 * `setTyping(false)` after sending; idle typing turns off by itself.
 */
export function useConversationPresence(conversationId: string | undefined) {
  const [presence, setPresence] = useState<ConversationPresence>(OFF);
  const channelRef = useRef<Ably.RealtimeChannel | null>(null);
  const typingRef = useRef({ active: false, sentAt: 0 });
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPresence(OFF);
    if (
      previewOnly ||
      !conversationId ||
      typeof window === "undefined" ||
      disabledForPage ||
      (lastFailureAt && Date.now() - lastFailureAt < RETRY_MS)
    )
      return;
    let cancelled = false;
    let client: Ably.Realtime | null = null;
    let tick: ReturnType<typeof setInterval> | null = null;
    typingRef.current = { active: false, sentAt: 0 };

    void (async () => {
      const first = await requestGrant(conversationId);
      if (cancelled) return;
      if (first.kind === "disabled") {
        disabledForPage = true;
        return;
      }
      if (first.kind === "error") {
        lastFailureAt = Date.now();
        return;
      }
      setPresence({ ...OFF, status: "connecting" });
      const { Realtime } = await import("ably");
      if (cancelled) return;
      const { grant } = first;
      let primed: Ably.TokenRequest | null = grant.tokenRequest;
      client = new Realtime({
        echoMessages: false,
        closeOnUnload: true,
        authCallback: (_params, callback) => {
          if (primed) {
            const token = primed;
            primed = null;
            callback(null, token);
            return;
          }
          void requestGrant(conversationId).then((probe) => {
            if (probe.kind === "ok") callback(null, probe.grant.tokenRequest);
            else callback("Realtime is unavailable.", null);
          });
        },
      });
      client.connection.on("failed", () => {
        if (cancelled) return;
        lastFailureAt = Date.now();
        setPresence(OFF);
      });
      const channel = client.channels.get(grant.channel);
      channelRef.current = channel;
      const refresh = async () => {
        if (cancelled) return;
        try {
          const members = await channel.presence.get();
          if (cancelled) return;
          setPresence({
            status: "live",
            ...presenceView(members, grant.otherUserId, Date.now()),
          });
        } catch {
          // Keep the last known state; the next presence event refreshes it.
        }
      };
      try {
        await channel.presence.subscribe(() => void refresh());
        // A server ping after their message commits: their typing is over.
        await channel.subscribe("message", (message) => {
          const data = message.data as { senderId?: string } | undefined;
          if (!message.clientId && data?.senderId === grant.otherUserId)
            setPresence((p) => ({ ...p, otherTyping: false }));
        });
        await channel.presence.enter({ typing: false, at: Date.now() });
        await refresh();
        // Stale typing flags expire even when no new presence event arrives.
        tick = setInterval(() => void refresh(), TYPING_TTL_MS / 2);
      } catch {
        // A switch to another conversation closes this client mid-setup;
        // that is not a failure worth backing off for.
        if (cancelled) return;
        lastFailureAt = Date.now();
        setPresence(OFF);
      }
    })();

    return () => {
      cancelled = true;
      if (tick) clearInterval(tick);
      if (idleTimer.current) clearTimeout(idleTimer.current);
      const channel = channelRef.current;
      channelRef.current = null;
      if (client) {
        const closing = client;
        // Leave first so the other side sees us go at once, not after Ably's
        // presence timeout; close regardless of how leaving went.
        void (channel?.presence.leave() ?? Promise.resolve())
          .catch(() => undefined)
          .finally(() => closing.close());
      }
    };
  }, [conversationId]);

  const setTyping = useCallback((active: boolean) => {
    const channel = channelRef.current;
    if (!channel) return;
    const now = Date.now();
    const state = typingRef.current;
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (active)
      idleTimer.current = setTimeout(() => {
        typingRef.current = { active: false, sentAt: Date.now() };
        void channel.presence
          .update({ typing: false, at: Date.now() })
          .catch(() => undefined);
      }, TYPING_IDLE_MS);
    if (
      active === state.active &&
      (!active || now - state.sentAt < TYPING_REFRESH_MS)
    )
      return;
    typingRef.current = { active, sentAt: now };
    void channel.presence.update({ typing: active, at: now }).catch(() => undefined);
  }, []);

  return { presence, setTyping };
}
