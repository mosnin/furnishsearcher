import { v } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { userError } from "./lib/errors";
import { emptyPage, notAvailable } from "./lib/stubs";
import { auditLogFields } from "./validators/admin";
import { waitlistFields, waitlistStatus } from "./validators/waitlist";
import { inquiryStatus } from "./validators/bookings";

/**
 * Platform admin consoles and actions (area E). Every function requires a
 * platform admin. Phase 1B stub: final signatures and the admin check; lists
 * are empty and actions are not available yet.
 */

async function requireAdmin(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw userError("Platform admin access required.");
  return user;
}

const auditLogDoc = v.object({
  _id: v.id("auditLog"),
  _creationTime: v.number(),
  ...auditLogFields,
});
const waitlistDoc = v.object({
  _id: v.id("waitlist"),
  _creationTime: v.number(),
  ...waitlistFields,
});

/** Suspends an account: sets `suspendedAt`, revokes sessions, reconciles listings, audits. */
export const suspendUser = mutation({
  args: { userId: v.id("users"), reason: v.string() },
  returns: v.null(),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return notAvailable();
  },
});

export const unsuspendUser = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return notAvailable();
  },
});

/** Audit log console, newest first, optionally for one target. */
export const auditLog = query({
  args: {
    paginationOpts: paginationOptsValidator,
    targetType: v.optional(v.string()),
    targetId: v.optional(v.string()),
  },
  returns: paginationResultValidator(auditLogDoc),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return { ...emptyPage, page: [] };
  },
});

/** Waitlist console. */
export const waitlist = query({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(waitlistStatus),
  },
  returns: paginationResultValidator(waitlistDoc),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return { ...emptyPage, page: [] };
  },
});

export const inviteFromWaitlist = mutation({
  args: { waitlistId: v.id("waitlist") },
  returns: v.null(),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return notAvailable();
  },
});

/** CSV text of the waitlist (bounded). */
export const exportWaitlist = query({
  args: { status: v.optional(waitlistStatus) },
  returns: v.object({ csv: v.string(), truncated: v.boolean() }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return notAvailable();
  },
});

/** Bookings console over `bookingInquiries.by_status_created`. */
export const bookings = query({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(inquiryStatus),
  },
  returns: paginationResultValidator(
    v.object({
      _id: v.id("bookingInquiries"),
      listingId: v.id("listings"),
      tenantId: v.id("users"),
      landlordId: v.id("users"),
      status: inquiryStatus,
      moveIn: v.number(),
      moveOut: v.number(),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return { ...emptyPage, page: [] };
  },
});

/** Bounded counts for the admin home. */
export const overview = query({
  args: {},
  returns: v.object({
    pendingListings: v.number(),
    openReports: v.number(),
    waitlistWaiting: v.number(),
    suspendedUsers: v.number(),
    capped: v.boolean(),
  }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return {
      pendingListings: 0,
      openReports: 0,
      waitlistWaiting: 0,
      suspendedUsers: 0,
      capped: false,
    };
  },
});

/** Paginated, projected users for the admin table (replaces users.getAll, M7). */
export const users = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
  },
  returns: paginationResultValidator(
    v.object({
      _id: v.id("users"),
      name: v.optional(v.string()),
      email: v.optional(v.string()),
      role: v.optional(v.string()),
      createdAt: v.number(),
      suspendedAt: v.optional(v.number()),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return { ...emptyPage, page: [] };
  },
});

/** Paginated, projected listings for the admin table (replaces listings.getAll, M7). */
export const listings = query({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(
      v.union(
        v.literal("active"),
        v.literal("inactive"),
        v.literal("pending"),
        v.literal("rejected"),
      ),
    ),
  },
  returns: paginationResultValidator(
    v.object({
      _id: v.id("listings"),
      title: v.string(),
      city: v.string(),
      state: v.string(),
      landlordId: v.id("users"),
      status: v.string(),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return { ...emptyPage, page: [] };
  },
});
