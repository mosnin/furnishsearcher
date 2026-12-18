"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type * as Ably from "ably";
import { conversationChannel, getRealtimeClient, refreshRealtimeCapability, typingChannel } from "@/lib/realtime";

const TYPING_THROTTLE_MS = 2_000;
const TYPING_EXPIRE_MS = 4_000;

export interface RealtimeConversationState {
  /** True once an Ably connection is attached to this conversation. False means Convex-only. */
  enabled: boolean;
  /** The other participant is present on the conversation channel. */
  otherOnline: boolean;
  /** The other participant typed within the last 4 seconds. */
  otherTyping: boolean;
  /** Timestamp of the last server "message" ping (use to scroll or clear typing). */
  lastPingAt: number | null;
  /** Call on every keystroke; publishes at most once per 2 seconds. */
  notifyTyping: () => void;
}

/**
 * Presence, typing and an instant new-message ping for one conversation (ADR-005).
 * Messages always come from Convex; this hook only decorates the thread and is a
 * no-op when realtime is disabled or the conversation id is missing.
 */
type ChannelState = { id: string | null; enabled: boolean; otherOnline: boolean; otherTyping: boolean; lastPingAt: number | null };
const IDLE: Omit<ChannelState, "id"> = { enabled: false, otherOnline: false, otherTyping: false, lastPingAt: null };

export function useRealtimeChannel(conversationId: string | null | undefined): RealtimeConversationState {
  // State is tagged with the conversation it belongs to, so switching threads never
  // shows the previous thread's presence/typing (no reset-in-effect needed).
  const [state, setState] = useState<ChannelState>({ id: null, ...IDLE });

  const typingChRef = useRef<Ably.RealtimeChannel | null>(null);
  const lastSentRef = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!conversationId) return;
    const patch = (p: Partial<ChannelState>) =>
      setState((s) => (s.id === conversationId ? { ...s, ...p } : { id: conversationId, ...IDLE, ...p }));
    const setEnabled = (enabled: boolean) => patch({ enabled });
    const setOtherOnline = (otherOnline: boolean) => patch({ otherOnline });
    const setOtherTyping = (otherTyping: boolean) => patch({ otherTyping });
    const setLastPingAt = (lastPingAt: number) => patch({ lastPingAt });

    let cancelled = false;
    let main: Ably.RealtimeChannel | null = null;
    let typing: Ably.RealtimeChannel | null = null;
    let me: string | null = null;

    const clearTyping = () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = null;
      setOtherTyping(false);
    };

    const syncPresence = async () => {
      if (!main) return;
      try {
        const members = await main.presence.get();
        if (!cancelled) setOtherOnline(members.some((m) => m.clientId && m.clientId !== me));
      } catch {
        /* presence unavailable: keep last known */
      }
    };

    const onPresence = () => void syncPresence();

    const onMessagePing = (msg: Ably.InboundMessage) => {
      // Server publishes carry no clientId; ignore anything a client could have sent.
      if (msg.clientId) return;
      setLastPingAt(Date.now());
      clearTyping();
    };

    const onTyping = (msg: Ably.InboundMessage) => {
      if (!msg.clientId || msg.clientId === me) return;
      setOtherTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setOtherTyping(false), TYPING_EXPIRE_MS);
    };

    const attach = async (client: Ably.Realtime, retried: boolean): Promise<void> => {
      main = client.channels.get(conversationChannel(conversationId));
      typing = client.channels.get(typingChannel(conversationId));
      try {
        await main.subscribe("message", onMessagePing);
        await typing.subscribe("typing", onTyping);
        main.presence.subscribe(onPresence);
        await main.presence.enter();
        if (cancelled) return;
        typingChRef.current = typing;
        setEnabled(true);
        await syncPresence();
      } catch (err) {
        // 40160: token capability doesn't include this (new) conversation. Re-authorize once.
        const code = (err as { code?: number } | null)?.code;
        if (!retried && !cancelled && code === 40160) {
          await refreshRealtimeCapability();
          if (!cancelled) return attach(client, true);
        }
        if (!cancelled) setEnabled(false);
      }
    };

    void getRealtimeClient().then((client) => {
      if (!client || cancelled) return;
      me = client.auth.clientId ?? null;
      void attach(client, false);
    });

    return () => {
      cancelled = true;
      typingChRef.current = null;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      const m = main;
      const t = typing;
      if (m) {
        m.unsubscribe("message", onMessagePing);
        m.presence.unsubscribe(onPresence);
        void m.presence.leave().catch(() => undefined);
        void m.detach().catch(() => undefined);
      }
      if (t) {
        t.unsubscribe("typing", onTyping);
        void t.detach().catch(() => undefined);
      }
    };
  }, [conversationId]);

  const notifyTyping = useCallback(() => {
    const ch = typingChRef.current;
    if (!ch) return;
    const now = Date.now();
    if (now - lastSentRef.current < TYPING_THROTTLE_MS) return;
    lastSentRef.current = now;
    void ch.publish("typing", null).catch(() => undefined);
  }, []);

  const cur = state.id === conversationId && conversationId ? state : IDLE;
  return { enabled: cur.enabled, otherOnline: cur.otherOnline, otherTyping: cur.otherTyping, lastPingAt: cur.lastPingAt, notifyTyping };
}
