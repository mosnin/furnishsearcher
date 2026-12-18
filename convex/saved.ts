import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, requireUser } from "./lib/auth";
import { rateLimit } from "./lib/rateLimit";
import { listingCard } from "./listings";

const MAX_SAVED = 500;

/** Save an active listing to the caller's favorites. Idempotent. */
export const save = mutation({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db
      .query("savedListings")
      .withIndex("by_tenant_listing", (q) => q.eq("tenantId", user._id).eq("listingId", listingId))
      .unique();
    if (existing) return existing._id;
    const listing = await ctx.db.get(listingId);
    if (!listing || listing.status !== "active") throw new Error("Listing not available");
    await rateLimit(ctx, `save:${user._id}`, 120, 60 * 60 * 1000);
    const count = (
      await ctx.db
        .query("savedListings")
        .withIndex("by_tenant", (q) => q.eq("tenantId", user._id))
        .take(MAX_SAVED)
    ).length;
    if (count >= MAX_SAVED) throw new Error(`You can save up to ${MAX_SAVED} listings`);
    return await ctx.db.insert("savedListings", { tenantId: user._id, listingId, savedAt: Date.now() });
  },
});

export const unsave = mutation({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db
      .query("savedListings")
      .withIndex("by_tenant_listing", (q) => q.eq("tenantId", user._id).eq("listingId", listingId))
      .unique();
    if (!existing) return null;
    await ctx.db.delete(existing._id);
    return existing._id;
  },
});

export const isSaved = query({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    const user = await getCurrentUser(ctx);
    if (!user) return false;
    const existing = await ctx.db
      .query("savedListings")
      .withIndex("by_tenant_listing", (q) => q.eq("tenantId", user._id).eq("listingId", listingId))
      .unique();
    return existing !== null;
  },
});

/** IDs of the caller's saved listings (for heart toggles on result grids). */
export const mySavedIds = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("savedListings")
      .withIndex("by_tenant", (q) => q.eq("tenantId", user._id))
      .take(MAX_SAVED);
    return rows.map((r) => r.listingId);
  },
});

/**
 * Caller's saved listings, newest first. Listings that are no longer live
 * come back with `listing: null, available: false` so the UI can offer removal.
 */
export const getSaved = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("savedListings")
      .withIndex("by_tenant", (q) => q.eq("tenantId", user._id))
      .order("desc")
      .take(200);
    const now = Date.now();
    const out = await Promise.all(
      rows.map(async (r) => {
        const l = await ctx.db.get(r.listingId);
        const available = !!l && l.status === "active";
        return {
          _id: r._id,
          listingId: r.listingId,
          savedAt: r.savedAt,
          available,
          listing: available ? listingCard(l!, now) : null,
        };
      })
    );
    return out.sort((a, b) => b.savedAt - a.savedAt);
  },
});
