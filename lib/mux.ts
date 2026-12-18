/**
 * Mux helpers shared by `convex/media.ts` and its tests. Pure functions only:
 * no Convex imports, so they run in the Convex runtime, in Node and in vitest.
 */

/** How far a webhook timestamp may be from now, either way (seconds). */
export const MUX_SIGNATURE_TOLERANCE_SECONDS = 300;

/** Largest webhook body we read. Mux events are a few kilobytes. */
export const MUX_WEBHOOK_MAX_BYTES = 256 * 1024;

const encoder = new TextEncoder();

async function hmacSha256Hex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload),
  );
  return Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++)
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

/**
 * Verifies a `mux-signature` header (`t=<unix seconds>,v1=<hex>[,v1=<hex>]`).
 * The signed payload is `${t}.${rawBody}` with HMAC-SHA256 and the webhook
 * signing secret. Any v1 signature may match (Mux sends more than one while a
 * secret is rotated). A timestamp more than five minutes from now, in either
 * direction, is refused, which bounds replay of a captured request.
 */
export async function verifyMuxSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowMs = Date.now(),
): Promise<boolean> {
  if (!header || !secret) return false;
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const index = part.indexOf("=");
    if (index < 1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key === "t") timestamp = value;
    else if (key === "v1" && /^[0-9a-f]{64}$/i.test(value))
      signatures.push(value.toLowerCase());
  }
  if (!timestamp || !/^\d{1,12}$/.test(timestamp) || !signatures.length)
    return false;
  if (
    Math.abs(nowMs / 1000 - Number(timestamp)) > MUX_SIGNATURE_TOLERANCE_SECONDS
  )
    return false;
  const expected = await hmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  let matched = false;
  for (const signature of signatures)
    matched = constantTimeEqual(signature, expected) || matched;
  return matched;
}

/** Builds a valid header for tests and local webhook replays. */
export async function signMuxPayload(
  rawBody: string,
  secret: string,
  nowMs = Date.now(),
) {
  const timestamp = String(Math.floor(nowMs / 1000));
  return `t=${timestamp},v1=${await hmacSha256Hex(secret, `${timestamp}.${rawBody}`)}`;
}

/** Marks Mux assets created by this app, so orphan cleanup never touches others. */
export const MUX_PASSTHROUGH_PREFIX = "globe-listing:";

export const listingPassthrough = (listingId: string) =>
  `${MUX_PASSTHROUGH_PREFIX}${listingId}`;

/** Longest listing video we keep (seconds). Longer uploads are rejected. */
export const MAX_VIDEO_SECONDS = 5 * 60;

/** Largest file the editor sends (bytes). Mux itself accepts far more. */
export const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;

/** Formats a duration as m:ss for captions ("1:05"). */
export function formatVideoDuration(seconds: number | undefined) {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0)
    return undefined;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
