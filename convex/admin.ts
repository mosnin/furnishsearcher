import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { audit, publicUser, requireAdmin } from "./lib/auth";
import { notify } from "./lib/notify";
import { DAY_MS, cleanOptional, cleanText, listingCard, recomputeListingRating } from "./lib/bookingRules";

/**
 * Admin console backend. Every function calls requireAdmin; every mutation
 * writes an auditLog row. Listing moderation approve/reject lives in listings.ts.
 */

// overview() runs ~30 bounded scans in one query; keep the total well under
// Convex's per-query read limits (16k docs / 8 MiB) even with large listing docs.
const COUNT_CAP = 200;
const SERIES_CAP = 1000;
const LISTING_SERIES_CAP = 100; // per status

const roleV = v.union(v.literal("tenant"), v.literal("landlord"), v.literal("admin"));
const bookingStatusV = v.union(
  v.literal("requested"),
  v.literal("offered"),
  v.literal("accepted"),
  v.literal("confirmed"),
  v.literal("active"),
  v.literal("completed"),
  v.literal("declined"),
  v.literal("withdrawn"),
  v.literal("cancelled"),
  v.literal("expired")
);
const reportStatusV = v.union(v.literal("open"), v.literal("resolved"), v.literal("dismissed"));
const waitlistStatusV = v.union(v.literal("waiting"), v.literal("invited"), v.literal("joined"));
const inboundKindV = v.union(v.literal("contact"), v.literal("affiliate"), v.literal("press"), v.literal("newsletter"));
const inboundStatusV = v.union(v.literal("new"), v.literal("handled"));

const appUrl = () => (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function adminUserView(u: Doc<"users">) {
  return {
    _id: u._id,
    name: u.name,
    displayName: u.displayName,
    email: u.email,
    role: u.role,
    avatar: u.profilePhoto ?? u.avatar,
    city: u.city,
    state: u.state,
    createdAt: u.createdAt,
    lastActiveAt: u.lastActiveAt,
    suspended: u.suspended ?? false,
    suspendedReason: u.suspendedReason,
    identityVerified: u.identityVerified ?? false,
    phoneVerified: u.phoneVerified ?? false,
    linkedinVerified: u.linkedinVerified ?? false,
    onboarded: u.onboarded ?? false,
  };
}

const counted = (n: number) => ({ count: n, capped: n >= COUNT_CAP });

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export const overview = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const now = Date.now();
    const since = now - 30 * DAY_MS;

    const usersByRole: Record<string, { count: number; capped: boolean }> = {};
    for (const role of ["tenant", "landlord", "admin"] as const) {
      const rows = await ctx.db.query("users").withIndex("by_role", (q) => q.eq("role", role)).take(COUNT_CAP);
      usersByRole[role] = counted(rows.length);
    }
    const listingsByStatus: Record<string, { count: number; capped: boolean }> = {};
    const listingsPerDay: Record<string, number> = {};
    let listingSeriesCapped = false;
    for (const status of ["active", "pending", "inactive", "rejected"] as const) {
      const rows = await ctx.db.query("listings").withIndex("by_status", (q) => q.eq("status", status)).take(COUNT_CAP);
      listingsByStatus[status] = counted(rows.length);
      const recent = await ctx.db
        .query("listings")
        .withIndex("by_status_created", (q) => q.eq("status", status).gte("createdAt", since))
        .take(LISTING_SERIES_CAP);
      if (recent.length >= LISTING_SERIES_CAP) listingSeriesCapped = true;
      for (const l of recent) listingsPerDay[dayKey(l.createdAt)] = (listingsPerDay[dayKey(l.createdAt)] ?? 0) + 1;
    }
    const bookingsByStatus: Record<string, { count: number; capped: boolean }> = {};
    for (const status of ["requested", "offered", "accepted", "confirmed", "active", "completed", "cancelled", "declined", "expired", "withdrawn"] as const) {
      const rows = await ctx.db.query("bookings").withIndex("by_status_expires", (q) => q.eq("status", status)).take(COUNT_CAP);
      bookingsByStatus[status] = counted(rows.length);
    }
    const waitlistWaiting = counted(
      (await ctx.db.query("waitlist").withIndex("by_status", (q) => q.eq("status", "waiting")).take(COUNT_CAP)).length
    );
    const openReports = counted(
      (await ctx.db.query("reports").withIndex("by_status", (q) => q.eq("status", "open")).take(COUNT_CAP)).length
    );
    let newInbound = 0;
    let newInboundCapped = false;
    for (const kind of ["contact", "affiliate", "press", "newsletter"] as const) {
      const n = (
        await ctx.db.query("inbound").withIndex("by_kind_status", (q) => q.eq("kind", kind).eq("status", "new")).take(COUNT_CAP)
      ).length;
      newInbound += n;
      if (n >= COUNT_CAP) newInboundCapped = true;
    }
    const signups = await ctx.db.query("users").withIndex("by_created", (q) => q.gte("createdAt", since)).take(SERIES_CAP);
    const signupsPerDay: Record<string, number> = {};
    for (const u of signups) signupsPerDay[dayKey(u.createdAt)] = (signupsPerDay[dayKey(u.createdAt)] ?? 0) + 1;

    const days: { day: string; signups: number; listings: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const day = dayKey(now - i * DAY_MS);
      days.push({ day, signups: signupsPerDay[day] ?? 0, listings: listingsPerDay[day] ?? 0 });
    }
    return {
      usersByRole,
      listingsByStatus,
      bookingsByStatus,
      waitlistWaiting,
      openReports,
      newInbound: { count: newInbound, capped: newInboundCapped },
      series: days,
      seriesCapped: signups.length >= SERIES_CAP || listingSeriesCapped,
      countCap: COUNT_CAP,
    };
  },
});

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

/**
 * Paginated users, newest first. `search` matches an exact email via index,
 * otherwise filters name/email substrings within each page (pages may be short).
 */
export const listUsers = query({
  args: { search: v.optional(v.string()), role: v.optional(roleV), paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const search = args.search?.trim().toLowerCase().slice(0, 200);
    if (search && search.includes("@")) {
      const rows = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", search)).take(10);
      const exact = rows.filter((u) => !args.role || u.role === args.role);
      if (exact.length) return { page: exact.map(adminUserView), isDone: true, continueCursor: "" };
    }
    const base = args.role
      ? ctx.db.query("users").withIndex("by_role", (q) => q.eq("role", args.role!))
      : ctx.db.query("users").withIndex("by_created");
    const result = await base.order("desc").paginate(args.paginationOpts);
    const page = search
      ? result.page.filter(
          (u) =>
            u.email.toLowerCase().includes(search) ||
            u.name.toLowerCase().includes(search) ||
            (u.displayName ?? "").toLowerCase().includes(search)
        )
      : result.page;
    return { ...result, page: page.map(adminUserView) };
  },
});

async function loadUser(ctx: MutationCtx, userId: Id<"users">) {
  const u = await ctx.db.get(userId);
  if (!u) throw new Error("User not found");
  return u;
}

export const setUserRole = mutation({
  args: { userId: v.id("users"), role: roleV },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    if (args.userId === admin._id) throw new Error("You cannot change your own role.");
    const u = await loadUser(ctx, args.userId);
    if (u.role === args.role) return null;
    await ctx.db.patch(u._id, { role: args.role });
    await audit(ctx, admin._id, "user.set_role", { table: "users", id: u._id }, `${u.role} -> ${args.role}`);
    return null;
  },
});

export const suspendUser = mutation({
  args: { userId: v.id("users"), reason: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const reason = cleanText(args.reason, "Reason", 500);
    if (args.userId === admin._id) throw new Error("You cannot suspend yourself.");
    const u = await loadUser(ctx, args.userId);
    await suspendAndDeactivate(ctx, admin._id, u._id, reason, reason);
    return null;
  },
});

/**
 * Suspend a user and take their live listings out of search. Unsuspending does
 * not re-activate listings: the host republishes (approval is retained).
 * Shared by suspendUser and resolveReport so both paths behave the same.
 */
async function suspendAndDeactivate(
  ctx: MutationCtx,
  adminId: Id<"users">,
  userId: Id<"users">,
  reason: string,
  auditDetail: string
) {
  await ctx.db.patch(userId, { suspended: true, suspendedReason: reason });
  const live = await ctx.db
    .query("listings")
    .withIndex("by_landlord_status", (q) => q.eq("landlordId", userId).eq("status", "active"))
    .take(200);
  const now = Date.now();
  for (const l of live) await ctx.db.patch(l._id, { status: "inactive", updatedAt: now });
  await audit(
    ctx,
    adminId,
    "user.suspend",
    { table: "users", id: userId },
    live.length ? `${auditDetail} (deactivated ${live.length} listing(s))` : auditDetail
  );
}

export const unsuspendUser = mutation({
  args: { userId: v.id("users"), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const reason = cleanOptional(args.reason, "Reason", 500);
    const u = await loadUser(ctx, args.userId);
    await ctx.db.patch(u._id, { suspended: false, suspendedReason: undefined });
    await audit(ctx, admin._id, "user.unsuspend", { table: "users", id: u._id }, reason);
    return null;
  },
});

export const setVerification = mutation({
  args: { userId: v.id("users"), identityVerified: v.optional(v.boolean()), phoneVerified: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const u = await loadUser(ctx, args.userId);
    const patch: Partial<Doc<"users">> = {};
    if (args.identityVerified !== undefined) patch.identityVerified = args.identityVerified;
    if (args.phoneVerified !== undefined) patch.phoneVerified = args.phoneVerified;
    if (!Object.keys(patch).length) return null;
    await ctx.db.patch(u._id, patch);
    await audit(ctx, admin._id, "user.set_verification", { table: "users", id: u._id }, JSON.stringify(patch));
    return null;
  },
});

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

async function reportTarget(ctx: QueryCtx, r: Doc<"reports">) {
  switch (r.targetType) {
    case "listing": {
      const id = ctx.db.normalizeId("listings", r.targetId);
      const l = id ? await ctx.db.get(id) : null;
      return l ? { kind: "listing" as const, listing: listingCard(l), landlordId: l.landlordId } : null;
    }
    case "user": {
      const id = ctx.db.normalizeId("users", r.targetId);
      const u = id ? await ctx.db.get(id) : null;
      return u ? { kind: "user" as const, user: adminUserView(u) } : null;
    }
    case "message": {
      const id = ctx.db.normalizeId("messages", r.targetId);
      const m = id ? await ctx.db.get(id) : null;
      if (!m) return null;
      const sender = await ctx.db.get(m.senderId);
      return {
        kind: "message" as const,
        content: m.content.slice(0, 1000),
        createdAt: m.createdAt,
        sender: sender ? adminUserView(sender) : null,
        receiverId: m.receiverId,
        listingId: m.listingId,
      };
    }
    case "review": {
      const id = ctx.db.normalizeId("reviews", r.targetId);
      const rv = id ? await ctx.db.get(id) : null;
      if (!rv) return null;
      return {
        kind: "review" as const,
        rating: rv.rating,
        comment: rv.comment.slice(0, 1000),
        hidden: rv.hidden ?? false,
        reviewerId: rv.reviewerId,
        listingId: rv.listingId,
      };
    }
  }
}

export const listReports = query({
  args: { status: reportStatusV, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const result = await ctx.db
      .query("reports")
      .withIndex("by_status", (q) => q.eq("status", args.status))
      .order("desc")
      .paginate(args.paginationOpts);
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (r) => ({
          ...r,
          reporter: publicUser(await ctx.db.get(r.reporterId)),
          target: await reportTarget(ctx, r),
        }))
      ),
    };
  },
});

async function setReviewHidden(ctx: MutationCtx, adminId: Id<"users">, reviewId: Id<"reviews">, hidden: boolean, reason?: string) {
  const r = await ctx.db.get(reviewId);
  if (!r) throw new Error("Review not found");
  await ctx.db.patch(r._id, { hidden });
  await recomputeListingRating(ctx, r.listingId);
  await audit(ctx, adminId, hidden ? "review.hide" : "review.unhide", { table: "reviews", id: r._id }, reason);
}

/** Which user a report's "suspend_user" action applies to. */
async function offendingUser(ctx: MutationCtx, r: Doc<"reports">): Promise<Id<"users"> | null> {
  if (r.targetType === "user") return ctx.db.normalizeId("users", r.targetId);
  if (r.targetType === "listing") {
    const id = ctx.db.normalizeId("listings", r.targetId);
    return id ? ((await ctx.db.get(id))?.landlordId ?? null) : null;
  }
  if (r.targetType === "message") {
    const id = ctx.db.normalizeId("messages", r.targetId);
    return id ? ((await ctx.db.get(id))?.senderId ?? null) : null;
  }
  const id = ctx.db.normalizeId("reviews", r.targetId);
  return id ? ((await ctx.db.get(id))?.reviewerId ?? null) : null;
}

export const resolveReport = mutation({
  args: {
    reportId: v.id("reports"),
    resolution: v.string(),
    action: v.optional(v.union(v.literal("hide_review"), v.literal("deactivate_listing"), v.literal("suspend_user"), v.literal("none"))),
    dismiss: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const resolution = cleanText(args.resolution, "Resolution", 1000);
    const r = await ctx.db.get(args.reportId);
    if (!r) throw new Error("Report not found");
    if (r.status !== "open") throw new Error("Report is already closed.");
    const action = args.action ?? "none";
    if (args.dismiss && action !== "none") throw new Error("A dismissed report cannot carry an enforcement action.");
    if (action === "hide_review") {
      if (r.targetType !== "review") throw new Error("hide_review applies to review reports only.");
      const id = ctx.db.normalizeId("reviews", r.targetId);
      if (!id) throw new Error("Review not found");
      await setReviewHidden(ctx, admin._id, id, true, `report ${r._id}: ${resolution}`);
    } else if (action === "deactivate_listing") {
      if (r.targetType !== "listing") throw new Error("deactivate_listing applies to listing reports only.");
      const id = ctx.db.normalizeId("listings", r.targetId);
      const l = id ? await ctx.db.get(id) : null;
      if (!l) throw new Error("Listing not found");
      await ctx.db.patch(l._id, { status: "inactive", updatedAt: Date.now() });
      await audit(ctx, admin._id, "listing.deactivate", { table: "listings", id: l._id }, `report ${r._id}: ${resolution}`);
      await notify(ctx, l.landlordId, {
        type: "listing_deactivated",
        title: "Your listing was deactivated",
        body: "It was found to violate our policies. Contact support if you think this is a mistake.",
        link: `/dashboard/landlord/listings`,
      });
    } else if (action === "suspend_user") {
      const uid = await offendingUser(ctx, r);
      if (!uid) throw new Error("User not found");
      if (uid === admin._id) throw new Error("You cannot suspend yourself.");
      await suspendAndDeactivate(ctx, admin._id, uid, resolution, `report ${r._id}: ${resolution}`);
    }
    const status = args.dismiss ? "dismissed" : "resolved";
    await ctx.db.patch(r._id, { status, resolution, resolvedBy: admin._id, resolvedAt: Date.now() });
    await audit(ctx, admin._id, `report.${status}`, { table: "reports", id: r._id }, `${action}: ${resolution}`);
    return null;
  },
});

export const hideReview = mutation({
  args: { reviewId: v.id("reviews"), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    await setReviewHidden(ctx, admin._id, args.reviewId, true, cleanOptional(args.reason, "Reason", 500));
    return null;
  },
});

export const unhideReview = mutation({
  args: { reviewId: v.id("reviews"), reason: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    await setReviewHidden(ctx, admin._id, args.reviewId, false, cleanOptional(args.reason, "Reason", 500));
    return null;
  },
});

// ---------------------------------------------------------------------------
// Waitlist
// ---------------------------------------------------------------------------

export const listWaitlist = query({
  args: { status: waitlistStatusV, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("waitlist")
      .withIndex("by_status", (q) => q.eq("status", args.status))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const inviteWaitlist = mutation({
  args: { id: v.id("waitlist") },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Waitlist entry not found");
    if (row.status === "joined") throw new Error("This person already joined.");
    await ctx.db.patch(row._id, { status: "invited", invitedAt: Date.now() });
    await audit(ctx, admin._id, "waitlist.invite", { table: "waitlist", id: row._id }, row.email);
    await ctx.scheduler.runAfter(0, internal.mailer.send, {
      to: row.email,
      subject: "Your invite is ready",
      heading: "You're in",
      paragraphs: [
        `${row.name ? `Hi ${row.name}, your` : "Your"} spot on the waitlist came up.`,
        "Create your account to start browsing and booking furnished stays.",
      ],
      ctaLabel: "Create your account",
      ctaUrl: `${appUrl()}/sign-up?email=${encodeURIComponent(row.email)}`,
    });
    return null;
  },
});

/** CSV-ready rows (bounded to 5,000). */
export const exportWaitlist = query({
  args: { status: v.optional(waitlistStatusV) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const rows = args.status
      ? await ctx.db.query("waitlist").withIndex("by_status", (q) => q.eq("status", args.status!)).order("desc").take(5000)
      : await ctx.db.query("waitlist").withIndex("by_created").order("desc").take(5000);
    return {
      columns: ["email", "name", "role", "city", "source", "referredBy", "status", "createdAt", "invitedAt"],
      rows: rows.map((r) => ({
        email: r.email,
        name: r.name ?? "",
        role: r.role,
        city: r.city ?? "",
        source: r.source ?? "",
        referredBy: r.referredBy ?? "",
        status: r.status,
        createdAt: new Date(r.createdAt).toISOString(),
        invitedAt: r.invitedAt ? new Date(r.invitedAt).toISOString() : "",
      })),
      truncated: rows.length >= 5000,
    };
  },
});

// ---------------------------------------------------------------------------
// Inbound
// ---------------------------------------------------------------------------

export const listInbound = query({
  args: { kind: inboundKindV, status: inboundStatusV, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("inbound")
      .withIndex("by_kind_status", (q) => q.eq("kind", args.kind).eq("status", args.status))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const markInboundHandled = mutation({
  args: { id: v.id("inbound") },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const row = await ctx.db.get(args.id);
    if (!row) throw new Error("Submission not found");
    if (row.status === "handled") return null;
    await ctx.db.patch(row._id, { status: "handled" });
    await audit(ctx, admin._id, "inbound.handled", { table: "inbound", id: row._id });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Audit log + bookings (support)
// ---------------------------------------------------------------------------

export const listAuditLog = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const result = await ctx.db.query("auditLog").withIndex("by_created").order("desc").paginate(args.paginationOpts);
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (a) => {
          const actor = a.actorId ? await ctx.db.get(a.actorId) : null;
          return { ...a, actor: actor ? { _id: actor._id, name: actor.name, email: actor.email } : null };
        })
      ),
    };
  },
});

export const listBookings = query({
  args: { status: bookingStatusV, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const result = await ctx.db
      .query("bookings")
      .withIndex("by_status_checkin", (q) => q.eq("status", args.status))
      .order("desc")
      .paginate(args.paginationOpts);
    return {
      ...result,
      page: await Promise.all(
        result.page.map(async (b) => {
          const [listing, guest, host] = await Promise.all([ctx.db.get(b.listingId), ctx.db.get(b.guestId), ctx.db.get(b.hostId)]);
          return {
            ...b,
            listing: listingCard(listing),
            guest: guest ? { _id: guest._id, name: guest.name, email: guest.email } : null,
            host: host ? { _id: host._id, name: host.name, email: host.email } : null,
          };
        })
      ),
    };
  },
});
