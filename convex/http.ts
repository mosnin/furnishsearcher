import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { Id } from "./_generated/dataModel";

type CreemData = {
  id: string;
  status?: string;
  amount_cents?: number;
  currency?: string;
  customer_id?: string;
  product_id?: string;
  checkout_id?: string;
  subscription_id?: string;
  transaction_id?: string;
  metadata?: {
    userId?: string;
    listingId?: string;
    purpose?: string;
    plan?: string;
  };
  current_period_start?: number;
  current_period_end?: number;
  cancel_at_period_end?: boolean;
};

type CreemWebhookEvent = { id: string; type: string; data: CreemData };

type Json = Record<string, unknown>;
const str = (x: unknown) => (typeof x === "string" && x ? x : undefined);
const idOf = (x: unknown) => str(x) ?? (x && typeof x === "object" ? str((x as Json).id) : undefined);
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
const ms = (x: unknown) => {
  if (typeof x === "number") return x < 1e12 ? x * 1000 : x;
  if (typeof x === "string") {
    const t = Date.parse(x);
    return Number.isNaN(t) ? undefined : t;
  }
  return undefined;
};

/**
 * Creem's documented envelope is { id, eventType, created_at, object: {...} }
 * with nested objects (object.customer, object.subscription, object.product).
 * The original handler expected { id, type, data: {...} }. Accept both.
 */
function normalizeCreemEvent(raw: Json): CreemWebhookEvent | null {
  const id = str(raw.id);
  const type = str(raw.eventType) ?? str(raw.type);
  const obj = ((raw.object ?? raw.data) as Json | undefined) ?? {};
  if (!id || !type) return null;
  const order = (obj.order as Json | undefined) ?? {};
  const sub = obj.subscription as Json | undefined;
  const isSubscriptionEvent = type.startsWith("subscription.");
  return {
    id,
    type,
    data: {
      id: str(obj.id) ?? "",
      status: str(obj.status),
      amount_cents: num(obj.amount_cents) ?? num(obj.amount) ?? num(order.amount),
      currency: str(obj.currency) ?? str(order.currency),
      customer_id: str(obj.customer_id) ?? idOf(obj.customer),
      product_id: str(obj.product_id) ?? idOf(obj.product),
      checkout_id: str(obj.checkout_id) ?? (type.startsWith("checkout.") ? str(obj.id) : undefined),
      subscription_id: str(obj.subscription_id) ?? idOf(sub) ?? (isSubscriptionEvent ? str(obj.id) : undefined),
      transaction_id: str(obj.transaction_id) ?? idOf(order.transaction) ?? idOf(obj.last_transaction),
      metadata: ((obj.metadata as Json | undefined) ?? (sub?.metadata as Json | undefined)) as CreemData["metadata"],
      current_period_start: ms(obj.current_period_start) ?? ms(obj.current_period_start_date),
      current_period_end: ms(obj.current_period_end) ?? ms(obj.current_period_end_date),
      cancel_at_period_end: typeof obj.cancel_at_period_end === "boolean" ? obj.cancel_at_period_end : undefined,
    },
  };
}

async function verifyCreemSignature(
  rawBody: string,
  signature: string,
  secret: string
): Promise<boolean> {
  const sig = signature.startsWith("sha256=") ? signature.slice(7) : signature;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(rawBody)
  );
  const expected = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  // Constant-time comparison
  if (sig.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < sig.length; i++) {
    mismatch |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return mismatch === 0;
}

function pickSubStatus(
  eventType: string
): "active" | "trialing" | "paused" | "canceled" | "expired" {
  switch (eventType) {
    case "subscription.active":
    case "subscription.updated":
    case "subscription.resumed":
      return "active";
    case "subscription.paused":
      return "paused";
    case "subscription.canceled":
      return "canceled";
    default:
      return "active";
  }
}

function pickPlan(
  plan: string | undefined
): "landlord_pro" | "landlord_premium" | "tenant_plus" | null {
  if (
    plan === "landlord_pro" ||
    plan === "landlord_premium" ||
    plan === "tenant_plus"
  ) {
    return plan;
  }
  return null;
}

const handleCreemWebhook = httpAction(async (ctx, request) => {
  const webhookSecret = process.env.CREEM_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return new Response("Webhook secret not configured", { status: 503 });
  }

  const rawBody = await request.text();
  const signatureHeader =
    request.headers.get("creem-signature") ??
    request.headers.get("x-creem-signature") ??
    "";

  const valid = await verifyCreemSignature(
    rawBody,
    signatureHeader,
    webhookSecret
  );
  if (!valid) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: CreemWebhookEvent | null;
  try {
    event = normalizeCreemEvent(JSON.parse(rawBody) as Json);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  if (!event) return new Response("Invalid event", { status: 400 });

  // Idempotency check
  const existing = await ctx.runQuery(internal.payments.findWebhookEvent, {
    source: "creem",
    eventId: event.id,
  });
  if (existing) {
    return new Response(JSON.stringify({ ok: true, duplicate: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    switch (event.type) {
      case "checkout.completed":
      case "transaction.completed": {
        const checkoutId = event.data.checkout_id ?? event.data.id ?? "";
        if (checkoutId) {
          await ctx.runMutation(internal.payments.applyCheckoutCompleted, {
            creemCheckoutId: checkoutId,
            creemTransactionId: event.data.transaction_id,
            creemCustomerId: event.data.customer_id,
            amountCents: event.data.amount_cents,
            currency: event.data.currency,
          });
        }
        break;
      }

      case "subscription.active":
      case "subscription.updated":
      case "subscription.resumed": {
        const subId = event.data.subscription_id ?? event.data.id;
        const metaUserId = event.data.metadata?.userId;
        const plan = pickPlan(event.data.metadata?.plan);
        if (subId && metaUserId && plan) {
          await ctx.runMutation(internal.payments.upsertSubscription, {
            userId: metaUserId as Id<"users">,
            creemSubscriptionId: subId,
            creemCustomerId: event.data.customer_id,
            creemProductId: event.data.product_id ?? "",
            plan,
            status: pickSubStatus(event.type),
            currentPeriodStart:
              event.data.current_period_start ?? Date.now(),
            currentPeriodEnd:
              event.data.current_period_end ??
              Date.now() + 30 * 24 * 3600 * 1000,
            cancelAtPeriodEnd: event.data.cancel_at_period_end,
          });
        } else if (subId) {
          await ctx.runMutation(internal.payments.patchSubscriptionStatus, {
            creemSubscriptionId: subId,
            status: pickSubStatus(event.type),
            cancelAtPeriodEnd: event.data.cancel_at_period_end,
          });
        }
        break;
      }

      case "subscription.paused":
      case "subscription.canceled": {
        const subId = event.data.subscription_id ?? event.data.id;
        if (subId) {
          await ctx.runMutation(internal.payments.patchSubscriptionStatus, {
            creemSubscriptionId: subId,
            status: pickSubStatus(event.type),
            cancelAtPeriodEnd: event.data.cancel_at_period_end,
          });
        }
        break;
      }

      default:
        // Acknowledge other events (checkout.created, customer.created, etc)
        break;
    }

    await ctx.runMutation(internal.payments.recordWebhookEvent, {
      source: "creem",
      eventId: event.id,
      eventType: event.type,
      payload: rawBody.slice(0, 20000),
    });
  } catch (err) {
    console.error("[creem] webhook processing failed", err instanceof Error ? err.message : err);
    return new Response(
      JSON.stringify({ error: "webhook processing failed" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});

// ---------------------------------------------------------------------------
// Mux (ADR-006)
// ---------------------------------------------------------------------------

const MUX_TOLERANCE_SEC = 300;

function timingSafeEqualHex(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret: string, payload: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Verifies `mux-signature: t=<unix>,v1=<hex>` over `${t}.${rawBody}`. */
async function verifyMuxSignature(rawBody: string, header: string, secret: string, nowMs = Date.now()) {
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  ) as Record<string, string>;
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(t) || !v1) return false;
  if (Math.abs(nowMs / 1000 - t) > MUX_TOLERANCE_SEC) return false;
  const expected = await hmacSha256Hex(secret, `${parts.t}.${rawBody}`);
  return timingSafeEqualHex(v1.toLowerCase(), expected);
}

type MuxEvent = {
  type?: string;
  data?: {
    id?: string;
    asset_id?: string;
    upload_id?: string;
    playback_ids?: { id?: string; policy?: string }[];
    duration?: number;
    aspect_ratio?: string;
    errors?: { type?: string; messages?: string[] };
    error?: { type?: string; message?: string };
  };
};

const handleMuxWebhook = httpAction(async (ctx, request) => {
  const secret = process.env.MUX_WEBHOOK_SECRET;
  if (!secret) return new Response("Mux webhooks not configured", { status: 503 });
  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) return new Response("Payload too large", { status: 413 });
  const ok = await verifyMuxSignature(rawBody, request.headers.get("mux-signature") ?? "", secret);
  if (!ok) return new Response("Invalid signature", { status: 401 });
  let event: MuxEvent;
  try {
    event = JSON.parse(rawBody) as MuxEvent;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const d = event.data ?? {};
  try {
    switch (event.type) {
      case "video.upload.asset_created":
        if (d.id && d.asset_id) await ctx.runMutation(internal.media.applyAssetCreated, { uploadId: d.id, assetId: d.asset_id });
        break;
      case "video.asset.ready": {
        if (!d.id) break;
        const playback = d.playback_ids?.find((p) => p.policy === "public") ?? d.playback_ids?.[0];
        await ctx.runMutation(internal.media.applyAssetReady, {
          assetId: d.id,
          uploadId: d.upload_id,
          playbackId: playback?.id,
          durationSec: typeof d.duration === "number" ? d.duration : undefined,
          aspectRatio: d.aspect_ratio,
        });
        break;
      }
      case "video.asset.errored":
        if (d.id) {
          await ctx.runMutation(internal.media.applyErrored, {
            assetId: d.id,
            uploadId: d.upload_id,
            error: d.errors?.messages?.join("; ") || d.errors?.type || "Asset processing failed",
          });
        }
        break;
      case "video.upload.errored":
      case "video.upload.cancelled":
        if (d.id) {
          await ctx.runMutation(internal.media.applyErrored, {
            uploadId: d.id,
            error: d.error?.message ?? (event.type === "video.upload.cancelled" ? "Upload cancelled" : "Upload failed"),
          });
        }
        break;
      default:
        break;
    }
  } catch (err) {
    console.error("[mux] webhook processing failed", err instanceof Error ? err.message : err);
    return new Response(JSON.stringify({ error: "webhook processing failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
});

const handleHealth = httpAction(async () => {
  return new Response(JSON.stringify({ ok: true, time: Date.now() }), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
});

const http = httpRouter();

http.route({
  path: "/webhooks/creem",
  method: "POST",
  handler: handleCreemWebhook,
});

http.route({ path: "/mux/webhook", method: "POST", handler: handleMuxWebhook });
http.route({ path: "/health", method: "GET", handler: handleHealth });

export default http;
