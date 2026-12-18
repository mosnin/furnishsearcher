import { v } from "convex/values";
import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { isRemoved, requireUser, revokeAuthSessions } from "./lib/auth";
import { currentAuthUser } from "./lib/authUsers";
import { userError } from "./lib/errors";
import { audit } from "./lib/audit";
import { auditLogFields } from "./validators/admin";
import { waitlistFields, waitlistStatus } from "./validators/waitlist";
import { inquiryStatus } from "./validators/bookings";
import { accountPage, accountRow, accountRole, csvCell } from "./lib/adminAccounts";

/**
 * Platform admin consoles and actions (area E, 00-plan section 5). Every
 * function requires a platform admin. Every list is paginated or capped, so no
 * admin screen reads a whole table (04 M7).
 */

type Ctx = QueryCtx | MutationCtx;

async function requireAdmin(ctx: Ctx) {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw userError("Platform admin access required.");
  return user;
}

/**
 * Privileged writes also need a live sign-in session, not only an unexpired
 * token, so a revoked session cannot act in the 15-minute JWT window (the same
 * rule as role changes, lib/accountRoles.ts).
 */
async function requireLiveAdmin(ctx: MutationCtx) {
  const admin = await requireAdmin(ctx);
  const authUser = await currentAuthUser(ctx);
  if (!authUser || !admin.authUserId || authUser._id !== admin.authUserId)
    throw userError("Your sign-in expired. Log in again.");
  return admin;
}

/** Counts shown on the overview are capped; a capped count shows as "200+". */
// Convex limits one query to 16,384 documents and 8 MiB read. The overview
// reads at most 3 role + 4 status + 3 queue counts and 7 series sources, so
// caps of 200 keep it near 3,400 documents even when every source is full.
const COUNT_CAP = 200;
const SERIES_DAYS = 30;
const SERIES_CAP = 200;
const DAY = 86_400_000;
const SUSPENDED_COUNTER = "admin:suspendedUsers";

async function bumpCounter(ctx: MutationCtx, name: string, delta: number) {
  const row = await ctx.db
    .query("counters")
    .withIndex("by_name", (q) => q.eq("name", name))
    .unique();
  if (row) await ctx.db.patch(row._id, { value: Math.max(0, row.value + delta) });
  else if (delta > 0) await ctx.db.insert("counters", { name, value: delta });
}

const name = (user: Doc<"users"> | null) =>
  user ? (user.displayName ?? user.name) : "Deleted account";

// ---------------------------------------------------------------------------
// Suspension (04 M9, 03 row 18)
// ---------------------------------------------------------------------------

/**
 * Suspends an account: sets `suspendedAt`, deletes every sign-in session,
 * unpublishes the owner's listings through publication.reconcileOwner and writes
 * an audit row, all in one transaction. `requireUser` refuses the account at
 * once (isAccountBlocked), so an unexpired token cannot act either.
 */
export const suspendUser = mutation({
  args: { userId: v.id("users"), reason: v.string() },
  returns: v.object({ sessionsRevoked: v.number() }),
  handler: async (ctx, args) => {
    const reason = args.reason.trim();
    await requireAdmin(ctx);
    if (reason.length < 3 || reason.length > 500)
      throw userError("Give a reason of 3 to 500 characters.");
    const admin = await requireLiveAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target || (await isRemoved(ctx, target)))
      throw userError("This account is no longer available.");
    if (target._id === admin._id) throw userError("You cannot suspend your own account.");
    if (target.role === "admin")
      throw userError("Change a platform admin's account type before suspending it.");
    if (target.suspendedAt !== undefined)
      throw userError("This account is already suspended.");
    const now = Date.now();
    await ctx.db.patch(target._id, { suspendedAt: now, suspendedReason: reason });
    const sessionsRevoked = await revokeAuthSessions(ctx, target);
    await ctx.scheduler.runAfter(0, internal.publication.reconcileOwner, {
      userId: target._id,
      cursor: null,
    });
    await bumpCounter(ctx, SUSPENDED_COUNTER, 1);
    await audit(ctx, {
      actorId: admin._id,
      action: "user.suspend",
      targetType: "users",
      targetId: target._id,
      detail: { reason, sessionsRevoked },
    });
    return { sessionsRevoked };
  },
});

/** Lifts a suspension. Listings that still meet every requirement go live again. */
export const unsuspendUser = mutation({
  args: { userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const admin = await requireLiveAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target || (await isRemoved(ctx, target)))
      throw userError("This account is no longer available.");
    if (target.suspendedAt === undefined)
      throw userError("This account is not suspended.");
    await ctx.db.patch(target._id, {
      suspendedAt: undefined,
      suspendedReason: undefined,
    });
    await ctx.scheduler.runAfter(0, internal.publication.reconcileOwner, {
      userId: target._id,
      cursor: null,
    });
    await bumpCounter(ctx, SUSPENDED_COUNTER, -1);
    await audit(ctx, {
      actorId: admin._id,
      action: "user.unsuspend",
      targetType: "users",
      targetId: target._id,
      detail: { suspendedFor: target.suspendedReason ?? "" },
    });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Audit log console (03 row 15)
// ---------------------------------------------------------------------------

const auditRow = v.object({
  _id: v.id("auditLog"),
  _creationTime: v.number(),
  ...auditLogFields,
  actorName: v.optional(v.string()),
  targetName: v.optional(v.string()),
});

async function targetName(ctx: QueryCtx, row: Doc<"auditLog">) {
  if (row.targetType === "users") {
    const id = ctx.db.normalizeId("users", row.targetId);
    return id ? name(await ctx.db.get(id)) : undefined;
  }
  if (row.targetType === "listings") {
    const id = ctx.db.normalizeId("listings", row.targetId);
    const listing = id ? await ctx.db.get(id) : null;
    return listing ? listing.title : "Deleted listing";
  }
  if (row.targetType === "waitlist") {
    const id = ctx.db.normalizeId("waitlist", row.targetId);
    const entry = id ? await ctx.db.get(id) : null;
    return entry?.email;
  }
  if (row.targetType === "reviews") {
    const id = ctx.db.normalizeId("reviews", row.targetId);
    const review = id ? await ctx.db.get(id) : null;
    return review?.title;
  }
  return undefined;
}

/** Rows one type-filtered audit page reads at most. */
const AUDIT_SCAN = 1000;

/** Audit log, newest first, optionally for one target type, one target or one actor. */
export const auditLog = query({
  args: {
    paginationOpts: paginationOptsValidator,
    targetType: v.optional(v.string()),
    targetId: v.optional(v.string()),
    actorId: v.optional(v.id("users")),
  },
  returns: paginationResultValidator(auditRow),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const opts = {
      ...args.paginationOpts,
      numItems: Math.max(1, Math.min(50, args.paginationOpts.numItems)),
    };
    const { targetType, targetId, actorId } = args;
    const result = await (targetType && targetId
      ? ctx.db
          .query("auditLog")
          .withIndex("by_target", (q) =>
            q.eq("targetType", targetType).eq("targetId", targetId),
          )
          .order("desc")
          .paginate(opts)
      : actorId
        ? ctx.db
            .query("auditLog")
            .withIndex("by_actor", (q) => q.eq("actorId", actorId))
            .order("desc")
            .paginate(opts)
        : targetType
          ? // A type alone has no time-ordered index (by_target sorts by target
            // id first), so filter the time index. maximumRowsRead keeps each
            // page bounded when the type is rare; the page may then be short
            // and the console loads further.
            ctx.db
              .query("auditLog")
              .withIndex("by_created")
              .order("desc")
              .filter((q) => q.eq(q.field("targetType"), targetType))
              .paginate({ ...opts, maximumRowsRead: AUDIT_SCAN })
          : ctx.db.query("auditLog").withIndex("by_created").order("desc").paginate(opts));
    const page = [];
    for (const row of result.page) {
      const actor = row.actorId ? await ctx.db.get(row.actorId) : null;
      const label = await targetName(ctx, row);
      page.push({
        ...row,
        ...(row.actorId ? { actorName: name(actor) } : {}),
        ...(label !== undefined ? { targetName: label } : {}),
      });
    }
    return { ...result, page };
  },
});

// ---------------------------------------------------------------------------
// Waitlist console
// ---------------------------------------------------------------------------

const waitlistDoc = v.object({
  _id: v.id("waitlist"),
  _creationTime: v.number(),
  ...waitlistFields,
});

export const waitlist = query({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(waitlistStatus),
  },
  returns: paginationResultValidator(waitlistDoc),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const status = args.status;
    return (
      status
        ? ctx.db
            .query("waitlist")
            .withIndex("by_status_created", (q) => q.eq("status", status))
        : ctx.db.query("waitlist").withIndex("by_created")
    )
      .order("desc")
      .paginate({
        ...args.paginationOpts,
        numItems: Math.max(1, Math.min(50, args.paginationOpts.numItems)),
      });
  },
});

/** Marks a waiting entry invited, emails the invite and writes an audit row. */
export const inviteFromWaitlist = mutation({
  args: { waitlistId: v.id("waitlist") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const admin = await requireLiveAdmin(ctx);
    const entry = await ctx.db.get(args.waitlistId);
    if (!entry) throw userError("Waitlist entry not found.");
    if (entry.status !== "waiting")
      throw userError("Only people who are still waiting can be invited.");
    const now = Date.now();
    await ctx.db.patch(entry._id, {
      status: "invited",
      invitedAt: now,
      invitedBy: admin._id,
    });
    await ctx.scheduler.runAfter(0, internal.emails.sendWaitlistEmail, {
      kind: "invite",
      email: entry.email,
      name: entry.name,
      key: `waitlist-invite-${entry._id}`,
    });
    await audit(ctx, {
      actorId: admin._id,
      action: "waitlist.invite",
      targetType: "waitlist",
      targetId: entry._id,
    });
    return null;
  },
});

/** Rows the CSV export includes at most. */
const EXPORT_CAP = 5000;

/** CSV text of the waitlist, newest first, capped at EXPORT_CAP rows. */
export const exportWaitlist = query({
  args: { status: v.optional(waitlistStatus) },
  returns: v.object({ csv: v.string(), truncated: v.boolean(), rows: v.number() }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const status = args.status;
    const rows = await (
      status
        ? ctx.db
            .query("waitlist")
            .withIndex("by_status_created", (q) => q.eq("status", status))
        : ctx.db.query("waitlist").withIndex("by_created")
    )
      .order("desc")
      .take(EXPORT_CAP + 1);
    const truncated = rows.length > EXPORT_CAP;
    const iso = (n?: number) => (n === undefined ? "" : new Date(n).toISOString());
    const lines = [
      "email,name,role,city,source,referred_by,status,joined_at,invited_at",
      ...rows
        .slice(0, EXPORT_CAP)
        .map((r) =>
          [
            r.email,
            r.name,
            r.role,
            r.city,
            r.source,
            r.referredBy,
            r.status,
            iso(r.createdAt),
            iso(r.invitedAt),
          ]
            .map(csvCell)
            .join(","),
        ),
    ];
    return { csv: `${lines.join("\r\n")}\r\n`, truncated, rows: Math.min(rows.length, EXPORT_CAP) };
  },
});

// ---------------------------------------------------------------------------
// Bookings console
// ---------------------------------------------------------------------------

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
      listingTitle: v.string(),
      listingCity: v.string(),
      tenantName: v.string(),
      landlordName: v.string(),
      occupants: v.number(),
      origin: v.optional(v.literal("offer")),
    }),
  ),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const status = args.status;
    const result = await (
      status
        ? ctx.db
            .query("bookingInquiries")
            .withIndex("by_status_created", (q) => q.eq("status", status))
        : ctx.db.query("bookingInquiries")
    )
      .order("desc")
      .paginate({
        ...args.paginationOpts,
        numItems: Math.max(1, Math.min(25, args.paginationOpts.numItems)),
      });
    const page = [];
    for (const row of result.page) {
      const [listing, tenant, landlord] = await Promise.all([
        ctx.db.get(row.listingId),
        ctx.db.get(row.tenantId),
        ctx.db.get(row.landlordId),
      ]);
      page.push({
        _id: row._id,
        listingId: row.listingId,
        tenantId: row.tenantId,
        landlordId: row.landlordId,
        status: row.status,
        moveIn: row.moveIn,
        moveOut: row.moveOut,
        createdAt: row.createdAt,
        listingTitle: listing?.title ?? "Deleted listing",
        listingCity: listing ? `${listing.city}, ${listing.state}` : "",
        tenantName: name(tenant),
        landlordName: name(landlord),
        occupants: row.occupants,
        ...(row.origin ? { origin: row.origin } : {}),
      });
    }
    return { ...result, page };
  },
});

// ---------------------------------------------------------------------------
// Overview (bounded)
// ---------------------------------------------------------------------------

const counted = v.object({ count: v.number(), capped: v.boolean() });
const count = (n: number) => ({ count: Math.min(n, COUNT_CAP), capped: n > COUNT_CAP });
const dayKey = (t: number) => Math.floor(t / DAY) * DAY;

/**
 * Counts for the admin home, each read through an index and capped at
 * COUNT_CAP, plus a 30-day series of sign-ups and new listings capped at
 * SERIES_CAP rows per source. Never reads a whole table.
 */
export const overview = query({
  args: {},
  returns: v.object({
    pendingListings: v.number(),
    openReports: v.number(),
    waitlistWaiting: v.number(),
    suspendedUsers: v.number(),
    capped: v.boolean(),
    countCap: v.number(),
    users: v.object({ tenant: counted, landlord: counted, admin: counted }),
    listings: v.object({
      active: counted,
      pending: counted,
      inactive: counted,
      rejected: counted,
    }),
    pendingRequests: counted,
    cases: counted,
    waiting: counted,
    series: v.array(
      v.object({ day: v.number(), signups: v.number(), listings: v.number() }),
    ),
    seriesCapped: v.boolean(),
  }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const now = Date.now();
    const since = dayKey(now) - (SERIES_DAYS - 1) * DAY;
    const signups = new Map<number, number>();
    const created = new Map<number, number>();
    let seriesCapped = false;

    const users = { tenant: count(0), landlord: count(0), admin: count(0) };
    for (const role of ["tenant", "landlord", "admin"] as const) {
      const rows = await ctx.db
        .query("users")
        .withIndex("by_role_created", (q) => q.eq("role", role))
        .take(COUNT_CAP + 1);
      users[role] = count(rows.length);
      const recent = await ctx.db
        .query("users")
        .withIndex("by_role_created", (q) => q.eq("role", role).gte("createdAt", since))
        .take(SERIES_CAP + 1);
      if (recent.length > SERIES_CAP) seriesCapped = true;
      for (const u of recent.slice(0, SERIES_CAP))
        signups.set(dayKey(u.createdAt), (signups.get(dayKey(u.createdAt)) ?? 0) + 1);
    }
    const listings = {
      active: count(0),
      pending: count(0),
      inactive: count(0),
      rejected: count(0),
    };
    for (const status of ["active", "pending", "inactive", "rejected"] as const) {
      const rows = await ctx.db
        .query("listings")
        .withIndex("by_status", (q) => q.eq("status", status))
        .take(COUNT_CAP + 1);
      listings[status] = count(rows.length);
      const recent = await ctx.db
        .query("listings")
        .withIndex("by_search_newest", (q) => q.eq("status", status).gte("createdAt", since))
        .take(SERIES_CAP + 1);
      if (recent.length > SERIES_CAP) seriesCapped = true;
      for (const l of recent.slice(0, SERIES_CAP))
        created.set(dayKey(l.createdAt), (created.get(dayKey(l.createdAt)) ?? 0) + 1);
    }
    const open = await ctx.db
      .query("supportCases")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .take(COUNT_CAP + 1);
    const waiting = await ctx.db
      .query("waitlist")
      .withIndex("by_status_created", (q) => q.eq("status", "waiting"))
      .take(COUNT_CAP + 1);
    const requests = await ctx.db
      .query("bookingInquiries")
      .withIndex("by_status_created", (q) => q.eq("status", "pending"))
      .take(COUNT_CAP + 1);
    const suspended = await ctx.db
      .query("counters")
      .withIndex("by_name", (q) => q.eq("name", SUSPENDED_COUNTER))
      .unique();
    const series = [];
    for (let day = since; day <= dayKey(now); day += DAY)
      series.push({
        day,
        signups: signups.get(day) ?? 0,
        listings: created.get(day) ?? 0,
      });
    const all = [
      ...Object.values(users),
      ...Object.values(listings),
      count(open.length),
      count(waiting.length),
      count(requests.length),
    ];
    return {
      pendingListings: listings.pending.count,
      openReports: Math.min(open.length, COUNT_CAP),
      waitlistWaiting: Math.min(waiting.length, COUNT_CAP),
      suspendedUsers: suspended?.value ?? 0,
      capped: all.some((c) => c.capped),
      countCap: COUNT_CAP,
      users,
      listings,
      pendingRequests: count(requests.length),
      cases: count(open.length),
      waiting: count(waiting.length),
      series,
      seriesCapped,
    };
  },
});

// ---------------------------------------------------------------------------
// Users and listings tables (replace users.getAll and listings.getAll, 04 M7)
// ---------------------------------------------------------------------------

/** Paginated, projected users. An email search is an exact, indexed lookup (04 L6). */
export const users = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    role: v.optional(v.union(v.literal("all"), accountRole)),
    status: v.optional(
      v.union(v.literal("all"), v.literal("active"), v.literal("suspended")),
    ),
  },
  returns: paginationResultValidator(accountRow),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return accountPage(ctx, args);
  },
});

const listingStatus = v.union(
  v.literal("active"),
  v.literal("inactive"),
  v.literal("pending"),
  v.literal("rejected"),
);

async function thumbnail(ctx: QueryCtx, listing: Doc<"listings">) {
  const asset = listing.photoAssets?.[0];
  if (asset) {
    if (asset.storageId) return (await ctx.storage.getUrl(asset.storageId)) ?? undefined;
    return asset.legacyUrl;
  }
  return listing.photos[0];
}

/** Paginated, projected listings, newest first; optional status and title search. */
export const listings = query({
  args: {
    paginationOpts: paginationOptsValidator,
    status: v.optional(listingStatus),
    search: v.optional(v.string()),
  },
  returns: paginationResultValidator(
    v.object({
      _id: v.id("listings"),
      title: v.string(),
      city: v.string(),
      state: v.string(),
      landlordId: v.id("users"),
      landlordName: v.string(),
      landlordSuspended: v.boolean(),
      status: v.string(),
      approvalStatus: v.optional(v.string()),
      moderationHold: v.boolean(),
      price: v.number(),
      views: v.number(),
      photo: v.optional(v.string()),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const search = args.search?.trim() ?? "";
    if (search.length > 120) throw userError("Shorten the listing search.");
    const status = args.status;
    const opts = {
      ...args.paginationOpts,
      numItems: Math.max(1, Math.min(25, args.paginationOpts.numItems)),
    };
    const result = search
      ? await ctx.db
          .query("listings")
          .withSearchIndex("search_text", (q) =>
            status
              ? q.search("searchText", search).eq("status", status)
              : q.search("searchText", search),
          )
          .paginate(opts)
      : await (
          status
            ? ctx.db
                .query("listings")
                .withIndex("by_search_newest", (q) => q.eq("status", status))
            : ctx.db.query("listings")
        )
          .order("desc")
          .paginate(opts);
    const page = [];
    for (const listing of result.page) {
      const owner = await ctx.db.get(listing.landlordId);
      const photo = await thumbnail(ctx, listing);
      page.push({
        _id: listing._id,
        title: listing.title,
        city: listing.city,
        state: listing.state,
        landlordId: listing.landlordId,
        landlordName: name(owner),
        landlordSuspended: owner?.suspendedAt !== undefined,
        status: listing.status,
        ...(listing.approvalStatus ? { approvalStatus: listing.approvalStatus } : {}),
        moderationHold: !!listing.moderationHold,
        price: listing.price,
        views: listing.views,
        ...(photo ? { photo } : {}),
        createdAt: listing.createdAt,
      });
    }
    return { ...result, page };
  },
});
