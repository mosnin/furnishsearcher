import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { getCurrentUser, isAdmin, requireListingOwner } from "./lib/auth";
import { cleanString } from "./listings";

const DAY = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 400;
const MAX_FUTURE_MS = 3 * 365 * DAY;
/** Longest block we may need to look back over (booked stays run up to ~3 years). */
const LOOKBACK_MS = 3 * 366 * DAY + DAY;

function validateRange(start: number, end: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error("Invalid dates");
  if (start >= end) throw new Error("Start date must be before end date");
  if (end - start > MAX_RANGE_DAYS * DAY) throw new Error(`A block can span at most ${MAX_RANGE_DAYS} days`);
  if (end < Date.now() - DAY) throw new Error("Block is entirely in the past");
  if (start > Date.now() + MAX_FUTURE_MS) throw new Error("Block is too far in the future");
}

/**
 * Calendar blocks for a listing, from yesterday onward (max 200).
 * Public visitors see date ranges + type for active listings only; the owner
 * and admins also get ids, notes and booking links.
 */
export const getByListing = query({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    const listing = await ctx.db.get(listingId);
    if (!listing) return [];
    const viewer = await getCurrentUser(ctx);
    const privileged = !!viewer && (viewer._id === listing.landlordId || isAdmin(viewer));
    if (!privileged && listing.status !== "active") return [];
    const now = Date.now();
    const cutoff = now - DAY;
    // Blocks starting from yesterday on, ascending (what a calendar shows first).
    const upcoming = await ctx.db
      .query("availabilityBlocks")
      .withIndex("by_listing_start", (q) => q.eq("listingId", listingId).gte("startDate", cutoff))
      .take(200);
    // Blocks that started earlier but are still running. Booked blocks can be as long as
    // the longest stay (~3 years), so look back that far, newest first, and keep the current ones.
    const earlier = await ctx.db
      .query("availabilityBlocks")
      .withIndex("by_listing_start", (q) =>
        q.eq("listingId", listingId).gte("startDate", now - LOOKBACK_MS).lt("startDate", cutoff)
      )
      .order("desc")
      .take(100);
    const current = [...earlier.filter((b) => b.endDate >= cutoff).reverse(), ...upcoming];
    if (privileged) return current;
    return current.map((b) => ({ startDate: b.startDate, endDate: b.endDate, type: b.type }));
  },
});

/** Hosts add "unavailable" blocks; "booked" blocks are written by the bookings engine. */
export const addBlock = mutation({
  args: {
    listingId: v.id("listings"),
    startDate: v.number(),
    endDate: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireListingOwner(ctx, args.listingId);
    validateRange(args.startDate, args.endDate);
    const existing = await ctx.db
      .query("availabilityBlocks")
      .withIndex("by_listing", (q) => q.eq("listingId", args.listingId))
      .take(501);
    if (existing.length > 500) throw new Error("Too many calendar blocks on this listing");
    return await ctx.db.insert("availabilityBlocks", {
      listingId: args.listingId,
      startDate: args.startDate,
      endDate: args.endDate,
      type: "unavailable",
      note: cleanString(args.note, "Note", 500),
      createdAt: Date.now(),
    });
  },
});

async function requireEditableBlock(
  ctx: Parameters<typeof requireListingOwner>[0],
  id: Id<"availabilityBlocks">
) {
  const block = await ctx.db.get(id);
  if (!block) throw new Error("Block not found");
  await requireListingOwner(ctx, block.listingId);
  if (block.type === "booked" || block.bookingId) {
    throw new Error("Booked dates are managed by the booking. Cancel the booking instead.");
  }
  return block;
}

export const updateBlock = mutation({
  args: {
    id: v.id("availabilityBlocks"),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { id, startDate, endDate, note }) => {
    const block = await requireEditableBlock(ctx, id);
    const start = startDate ?? block.startDate;
    const end = endDate ?? block.endDate;
    validateRange(start, end);
    await ctx.db.patch(id, {
      startDate: start,
      endDate: end,
      ...(note !== undefined ? { note: cleanString(note, "Note", 500) } : {}),
    });
    return null;
  },
});

export const removeBlock = mutation({
  args: { id: v.id("availabilityBlocks") },
  handler: async (ctx, { id }) => {
    await requireEditableBlock(ctx, id);
    await ctx.db.delete(id);
    return null;
  },
});
