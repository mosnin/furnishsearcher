import { v } from "convex/values";
import { action, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

/**
 * Creem checkout actions. Billing design is out of scope for this pass; this
 * module only enforces identity: the paying user comes from ctx.auth, listing
 * ownership is checked server-side, and redirect URLs must stay on APP_URL.
 * Without CREEM_API_KEY the actions fail with a clear "not configured" error
 * (payments.billingStatus lets the UI hide billing first).
 */

/** Product IDs come from Convex env; a missing one fails loudly instead of using a placeholder. */
function productId(key: "landlord_pro" | "landlord_premium" | "tenant_plus" | "feature_listing"): string {
  const env = {
    landlord_pro: process.env.CREEM_PRODUCT_LANDLORD_PRO,
    landlord_premium: process.env.CREEM_PRODUCT_LANDLORD_PREMIUM,
    tenant_plus: process.env.CREEM_PRODUCT_TENANT_PLUS,
    feature_listing: process.env.CREEM_PRODUCT_FEATURE_LISTING,
  }[key];
  if (!env) throw new Error("Billing is not configured for this plan");
  return env;
}

type CreemCheckoutResponse = { id: string; checkout_url: string };

async function creemFetch<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const apiKey = process.env.CREEM_API_KEY;
  if (!apiKey) throw new Error("Billing is not configured");
  const baseUrl = apiKey.startsWith("creem_test_") ? "https://test-api.creem.io" : "https://api.creem.io";
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "x-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error(`[creem] ${res.status}: ${(await res.text()).slice(0, 500)}`);
    throw new Error("Payment provider error. Please try again.");
  }
  return (await res.json()) as T;
}

/** Redirects must be same-origin with APP_URL (relative paths are resolved against it). */
function safeRedirect(url: string | undefined, fallbackPath: string): string {
  const base = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  if (!url) return `${base}${fallbackPath}`;
  let parsed: URL;
  try {
    parsed = new URL(url, base);
  } catch {
    throw new Error("Invalid redirect URL");
  }
  if (parsed.origin !== new URL(base).origin) throw new Error("Redirect URL must be on this site");
  return parsed.toString();
}

async function caller(ctx: ActionCtx, listingId?: Id<"listings">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");
  const user = await ctx.runQuery(internal.payments.checkoutContext, { clerkId: identity.subject, listingId });
  if (!user) throw new Error("Account not found");
  return user;
}

export const createSubscriptionCheckout = action({
  args: {
    plan: v.union(v.literal("landlord_pro"), v.literal("landlord_premium"), v.literal("tenant_plus")),
    successUrl: v.optional(v.string()),
    cancelUrl: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ checkoutUrl: string; checkoutId: string }> => {
    const user = await caller(ctx);
    const product = productId(args.plan);
    const response = await creemFetch<CreemCheckoutResponse>("/v1/checkouts", {
      product_id: product,
      success_url: safeRedirect(args.successUrl, "/dashboard/landlord/billing?status=success"),
      cancel_url: safeRedirect(args.cancelUrl, "/dashboard/landlord/billing"),
      customer_email: user.email || undefined,
      request_id: `sub_${user.userId}_${Date.now()}`,
      metadata: { userId: user.userId, purpose: "subscription", plan: args.plan },
    });
    await ctx.runMutation(internal.payments.recordPendingCheckout, {
      userId: user.userId,
      creemCheckoutId: response.id,
      productId: product,
      purpose: "subscription",
      amountCents: 0,
      currency: "USD",
      metadata: JSON.stringify({ plan: args.plan }),
    });
    return { checkoutUrl: response.checkout_url, checkoutId: response.id };
  },
});

export const createFeatureListingCheckout = action({
  args: {
    listingId: v.id("listings"),
    successUrl: v.optional(v.string()),
    cancelUrl: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ checkoutUrl: string; checkoutId: string }> => {
    const user = await caller(ctx, args.listingId);
    if (!user.ownsListing) throw new Error("You can only feature your own listings");
    const product = productId("feature_listing");
    const response = await creemFetch<CreemCheckoutResponse>("/v1/checkouts", {
      product_id: product,
      success_url: safeRedirect(args.successUrl, "/dashboard/landlord/listings?featured=success"),
      cancel_url: safeRedirect(args.cancelUrl, "/dashboard/landlord/listings"),
      customer_email: user.email || undefined,
      request_id: `feat_${args.listingId}_${Date.now()}`,
      metadata: { userId: user.userId, listingId: args.listingId, purpose: "feature_listing" },
    });
    await ctx.runMutation(internal.payments.recordPendingCheckout, {
      userId: user.userId,
      creemCheckoutId: response.id,
      productId: product,
      purpose: "feature_listing",
      listingId: args.listingId,
      amountCents: 2900, // placeholder until the webhook reports the real amount
      currency: "USD",
    });
    return { checkoutUrl: response.checkout_url, checkoutId: response.id };
  },
});
