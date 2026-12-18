import { findActiveUser, requireUser } from "./lib/auth";
import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import type { MutationCtx } from "./_generated/server";
import { publiclyVisible } from "./lib/publication";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { userError } from "./lib/errors";

async function requireManualBlock(
  ctx: MutationCtx,
  block: Doc<"availabilityBlocks">,
) {
  const booking = block.inquiryId
    ? await ctx.db.get(block.inquiryId)
    : await ctx.db
        .query("bookingInquiries")
        .withIndex("by_availability_block", (q) =>
          q.eq("availabilityBlockId", block._id),
        )
        .first();
  if (booking)
    throw userError(
      "Manage this confirmed stay through Booking inquiries so its dates, status and history stay together.",
    );
}

export const getByListing = query({
  args: { listingId: v.id("listings") },
  returns: v.array(
    v.object({
      _id: v.id("availabilityBlocks"),
      _creationTime: v.number(),
      listingId: v.id("listings"),
      startDate: v.number(),
      endDate: v.number(),
      type: v.union(v.literal("unavailable"), v.literal("booked")),
      inquiryId: v.optional(v.id("bookingInquiries")),
      title: v.optional(v.string()),
      note: v.optional(v.string()),
      calendarFeedId: v.optional(v.id("calendarFeeds")),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx, args): Promise<Doc<"availabilityBlocks">[]> => {
    const listing = await ctx.db.get(args.listingId);
    if (!listing) return [];
    const identity = await ctx.auth.getUserIdentity();
    const user = identity ? await findActiveUser(ctx, identity.subject) : null;
    const canManage =
      user?._id === listing.landlordId || user?.role === "admin";
    if (!canManage && !(await publiclyVisible(ctx, listing))) return [];
    const blocks = await ctx.db
      .query("availabilityBlocks")
      .withIndex("by_listing_start", (q) => q.eq("listingId", args.listingId))
      .take(4001);
    if (blocks.length > 4000)
      throw userError(
        "This property's calendar requires an availability review.",
      );
    return blocks.map((block) => {
      if (canManage) return block;
      const {
        note: _note,
        title: _title,
        inquiryId: _inquiry,
        calendarFeedId: _feed,
        ...publicBlock
      } = block;
      return publicBlock;
    });
  },
});

export const addBlock = mutation({
  returns: v.id("availabilityBlocks"),
  args: {
    listingId: v.id("listings"),
    startDate: v.number(),
    endDate: v.number(),
    type: v.union(v.literal("unavailable"), v.literal("booked")),
    title: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const listing = await ctx.db.get(args.listingId);
    if (!listing) throw userError("Listing not found");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller._id !== listing.landlordId && caller.role !== "admin") {
      throw userError("Not authorized");
    }
    if (
      !Number.isFinite(args.startDate) ||
      !Number.isFinite(args.endDate) ||
      args.startDate >= args.endDate
    ) {
      throw userError("Start date must be before end date");
    }

    if ((args.title?.length ?? 0) > 100 || (args.note?.length ?? 0) > 2000)
      throw userError(
        "Use an event name up to 100 characters and note up to 2000 characters.",
      );
    return await ctx.db.insert("availabilityBlocks", {
      listingId: args.listingId,
      startDate: args.startDate,
      endDate: args.endDate,
      type: args.type,
      title: args.title?.trim(),
      note: args.note,
      createdAt: Date.now(),
    });
  },
});

export const updateBlock = mutation({
  returns: v.null(),
  args: {
    id: v.id("availabilityBlocks"),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
    type: v.optional(v.union(v.literal("unavailable"), v.literal("booked"))),
    title: v.optional(v.string()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const block = await ctx.db.get(args.id);
    if (!block) throw userError("Block not found");

    const listing = await ctx.db.get(block.listingId);
    if (!listing) throw userError("Listing not found");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller._id !== listing.landlordId && caller.role !== "admin") {
      throw userError("Not authorized");
    }

    if (block.calendarFeedId)
      throw userError(
        "Imported dates are managed through the linked calendar.",
      );
    await requireManualBlock(ctx, block);
    const { id, ...fields } = args;
    const updates = Object.fromEntries(
      Object.entries(fields).filter(([, val]) => val !== undefined),
    );

    const newStart =
      (updates.startDate as number | undefined) ?? block.startDate;
    const newEnd = (updates.endDate as number | undefined) ?? block.endDate;
    if (
      !Number.isFinite(newStart) ||
      !Number.isFinite(newEnd) ||
      newStart >= newEnd
    )
      throw userError("Start date must be before end date");

    if ((args.title?.length ?? 0) > 100 || (args.note?.length ?? 0) > 2000)
      throw userError(
        "Use an event name up to 100 characters and note up to 2000 characters.",
      );
    await ctx.db.patch(args.id, updates);
    await ctx.scheduler.runAfter(0, internal.housingRequests.scanListing, {
      listingId: listing._id,
      cursor: null,
    });
    return null;
  },
});

export const removeBlock = mutation({
  returns: v.null(),
  args: { id: v.id("availabilityBlocks") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const block = await ctx.db.get(args.id);
    if (!block) throw userError("Block not found");

    const listing = await ctx.db.get(block.listingId);
    if (!listing) throw userError("Listing not found");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller._id !== listing.landlordId && caller.role !== "admin") {
      throw userError("Not authorized");
    }

    if (block.calendarFeedId)
      throw userError(
        "Imported dates are managed through the linked calendar.",
      );
    await requireManualBlock(ctx, block);
    await ctx.db.delete(args.id);
    await ctx.scheduler.runAfter(0, internal.housingRequests.scanListing, {
      listingId: listing._id,
      cursor: null,
    });
    return null;
  },
});

/** Longest window `forOwner` reads, in days. */
export const OWNER_CALENDAR_MAX_DAYS = 92;
const DAY_MS = 86_400_000;
const ownerBlock = v.object({
  _id: v.id("availabilityBlocks"),
  startDate: v.number(),
  endDate: v.number(),
  /** booking: a confirmed stay; manual: owner-blocked; imported: Airbnb/Vrbo. */
  source: v.union(v.literal("booking"), v.literal("manual"), v.literal("imported")),
  label: v.string(),
  inquiryId: v.optional(v.id("bookingInquiries")),
});
const ownerHold = v.object({
  inquiryId: v.id("bookingInquiries"),
  status: v.union(v.literal("pending"), v.literal("offered")),
  moveIn: v.number(),
  moveOut: v.number(),
  guestName: v.string(),
  expiresAt: v.optional(v.number()),
});

/** First name only: the calendar is a glanceable view, not a guest record. */
function firstName(user: Doc<"users"> | null) {
  const name = (user?.displayName ?? user?.name ?? "").trim();
  return name.split(/\s+/)[0] || "Traveler";
}

/**
 * Multi-listing host calendar (03 7d). Pages through the owner's rentals
 * (at most 12 per page) and returns, for a window of at most 92 days, each
 * rental's blocks plus open requests and offers that overlap the window.
 * Every read is bounded: 200 blocks and 20 open requests per rental.
 */
export const forOwner = query({
  args: {
    start: v.number(),
    days: v.number(),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(
    v.object({
      listingId: v.id("listings"),
      title: v.string(),
      unitName: v.optional(v.string()),
      city: v.string(),
      status: v.string(),
      blocks: v.array(ownerBlock),
      holds: v.array(ownerHold),
      truncated: v.boolean(),
    }),
  ),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (user.role !== "landlord")
      throw userError("Only property owners have a host calendar.");
    if (
      !Number.isSafeInteger(args.start) ||
      args.start % DAY_MS !== 0 ||
      !Number.isInteger(args.days) ||
      args.days < 1 ||
      args.days > OWNER_CALENDAR_MAX_DAYS
    )
      throw userError("Choose a calendar window of up to 92 days.");
    const end = args.start + args.days * DAY_MS;
    const result = await ctx.db
      .query("listings")
      .withIndex("by_owner_created", (q) => q.eq("landlordId", user._id))
      .order("desc")
      .paginate({
        ...args.paginationOpts,
        numItems: Math.max(1, Math.min(12, args.paginationOpts.numItems)),
      });
    const names = new Map<string, string>();
    const guest = async (id: Doc<"users">["_id"]) => {
      if (!names.has(id)) names.set(id, firstName(await ctx.db.get(id)));
      return names.get(id)!;
    };
    const page = [];
    for (const listing of result.page) {
      const raw = await ctx.db
        .query("availabilityBlocks")
        .withIndex("by_listing_end", (q) =>
          q.eq("listingId", listing._id).gt("endDate", args.start),
        )
        .take(201);
      const inWindow = raw.slice(0, 200).filter((b) => b.startDate < end);
      const blocks = [];
      for (const block of inWindow) {
        const booking = block.inquiryId ? await ctx.db.get(block.inquiryId) : null;
        const source = block.calendarFeedId
          ? ("imported" as const)
          : booking || block.type === "booked"
            ? ("booking" as const)
            : ("manual" as const);
        blocks.push({
          _id: block._id,
          startDate: block.startDate,
          endDate: block.endDate,
          source,
          label:
            booking && booking.landlordId === user._id
              ? await guest(booking.tenantId)
              : source === "imported"
                ? (block.title?.trim() || "Imported")
                : (block.title?.trim() || (source === "booking" ? "Booked" : "Blocked")),
          ...(booking && booking.landlordId === user._id
            ? { inquiryId: booking._id }
            : {}),
        });
      }
      const holds = [];
      for (const status of ["pending", "offered"] as const) {
        const open = await ctx.db
          .query("bookingInquiries")
          .withIndex("by_listingId_and_status", (q) =>
            q.eq("listingId", listing._id).eq("status", status),
          )
          .take(20);
        for (const i of open) {
          if (i.landlordId !== user._id || i.moveIn >= end || i.moveOut <= args.start)
            continue;
          if (i.expiresAt !== undefined && i.expiresAt <= Date.now()) continue;
          holds.push({
            inquiryId: i._id,
            status,
            moveIn: i.moveIn,
            moveOut: i.moveOut,
            guestName: await guest(i.tenantId),
            ...(i.expiresAt !== undefined ? { expiresAt: i.expiresAt } : {}),
          });
        }
      }
      page.push({
        listingId: listing._id,
        title: listing.title || "Untitled property",
        ...(listing.unitName ? { unitName: listing.unitName } : {}),
        city: listing.city,
        status: listing.status,
        blocks,
        holds,
        truncated: raw.length > 200,
      });
    }
    return { ...result, page };
  },
});
