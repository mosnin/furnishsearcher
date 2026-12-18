"use client";

import type * as Ably from "ably";

/**
 * Optional Ably realtime client (ADR-005).
 *
 * Convex reactive queries stay the source of truth for messages. Ably only adds
 * presence, typing and an instant "new message" ping. The client is created
 * lazily (dynamic import, so the Ably bundle never ships to pages that don't use it)
 * and only after `POST /api/realtime/token` proves realtime is configured.
 *
 * - 503 or `{enabled:false}`: realtime is disabled for this page load; never retried.
 * - 401/403/5xx/network: returns null and backs off for RETRY_MS, so a broken
 *   endpoint can never cause a request storm.
 */

const TOKEN_URL = "/api/realtime/token";
const RETRY_MS = 60_000;

type TokenProbe =
  | { kind: "ok"; tokenRequest: Ably.TokenRequest }
  | { kind: "disabled" }
  | { kind: "error"; message: string };

let disabled = false;
let lastFailureAt = 0;
let clientPromise: Promise<Ably.Realtime | null> | null = null;

async function fetchToken(): Promise<TokenProbe> {
  try {
    const res = await fetch(TOKEN_URL, { method: "POST", credentials: "same-origin", cache: "no-store" });
    if (res.status === 503) return { kind: "disabled" };
    const body = (await res.json().catch(() => null)) as (Ably.TokenRequest & { enabled?: boolean }) | null;
    if (body && body.enabled === false) return { kind: "disabled" };
    if (!res.ok || !body || !body.keyName) return { kind: "error", message: `Realtime token request failed (${res.status})` };
    return { kind: "ok", tokenRequest: body };
  } catch (err) {
    return { kind: "error", message: err instanceof Error ? err.message : "Realtime token request failed" };
  }
}

async function createClient(): Promise<Ably.Realtime | null> {
  const first = await fetchToken();
  if (first.kind === "disabled") {
    disabled = true;
    return null;
  }
  if (first.kind === "error") {
    lastFailureAt = Date.now();
    return null;
  }

  const { Realtime } = await import("ably");
  let primed: Ably.TokenRequest | null = first.tokenRequest;

  const client = new Realtime({
    echoMessages: false,
    closeOnUnload: true,
    authCallback: (_params, callback) => {
      // Reuse the probe's token for the first connection; fetch fresh ones on renewal.
      if (primed) {
        const t = primed;
        primed = null;
        callback(null, t);
        return;
      }
      void fetchToken().then((probe) => {
        if (probe.kind === "ok") return callback(null, probe.tokenRequest);
        if (probe.kind === "disabled") {
          disabled = true;
          clientPromise = null;
          // Closing stops Ably's own reconnect loop.
          queueMicrotask(() => client.close());
        }
        callback(probe.kind === "disabled" ? "Realtime disabled" : probe.message, null);
      });
    },
  });

  client.connection.on("failed", () => {
    // Permanent failure (bad key, capability). Drop the singleton and back off.
    lastFailureAt = Date.now();
    clientPromise = null;
  });

  return client;
}

/** Shared Ably client, or null when realtime is unavailable. Safe to call often. */
export function getRealtimeClient(): Promise<Ably.Realtime | null> {
  if (typeof window === "undefined" || disabled) return Promise.resolve(null);
  if (clientPromise) return clientPromise;
  if (lastFailureAt && Date.now() - lastFailureAt < RETRY_MS) return Promise.resolve(null);
  clientPromise = createClient().then((c) => {
    if (!c) clientPromise = null;
    return c;
  });
  return clientPromise;
}

/** Ask the server for a fresh token (e.g. after starting a new conversation the old token can't see). */
export async function refreshRealtimeCapability(): Promise<void> {
  const client = clientPromise ? await clientPromise : null;
  if (!client) return;
  try {
    await client.auth.authorize();
  } catch {
    // Ignore: presence/typing for the new channel stay hidden until the next renewal.
  }
}

export function isRealtimeDisabled() {
  return disabled;
}

export const conversationChannel = (conversationId: string) => `conversation:${conversationId}`;
export const typingChannel = (conversationId: string) => `conversation:${conversationId}:typing`;
