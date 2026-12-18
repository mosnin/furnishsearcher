import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import crons from "../convex/crons";
import { api, internal } from "../convex/_generated/api";
import { isUserError } from "../convex/lib/errors";
import { NOT_AVAILABLE } from "../convex/lib/stubs";
import { publicListingDetail } from "../convex/lib/publicListingDetail";
import {
  emptyListingDetails,
  validateListingDetails,
} from "../lib/listing-details";

const modules = import.meta.glob("../convex/**/*.ts");
const page = { numItems: 10, cursor: null };

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (authUserId: string, role: "tenant" | "landlord" | "admin") =>
      ctx.db.insert("users", {
        authUserId,
        role,
        name: authUserId,
        email: `${authUserId}@example.test`,
        createdAt: 0,
      });
    const owner = await user("owner", "landlord");
    const tenant = await user("tenant", "tenant");
    await user("admin", "admin");
    const listing = await ctx.db.insert("listings", {
      landlordId: owner,
      title: "Rustic cabin",
      description: "Synthetic",
      city: "Flagstaff",
      state: "AZ",
      zip: "86001",
      address: "Private",
      price: 2000,
      bedrooms: 1,
      bathrooms: 1,
      propertyType: "Cabin",
      amenities: [],
      photos: [],
      petFriendly: false,
      utilitiesIncluded: false,
      parkingIncluded: false,
      availableFrom: 0,
      minStay: 30,
      status: "active",
      searchState: "AZ",
      createdAt: 0,
      views: 0,
      tags: ["rustic", "winter"],
      searchText: "rustic winter cabin flagstaff arizona",
    });
    return { owner, tenant, listing };
  });
  return {
    t,
    ids,
    admin: t.withIdentity({ subject: "admin" }),
    tenant: t.withIdentity({ subject: "tenant" }),
  };
}

describe("1B schema additions", () => {
  it("accepts the optional listing search fields and serves the search_text index", async () => {
    const { t, ids } = await fixture();
    const hits = await t.run((ctx) =>
      ctx.db
        .query("listings")
        .withSearchIndex("search_text", (q) =>
          q.search("searchText", "winter cabin").eq("status", "active").eq("searchState", "AZ"),
        )
        .take(5),
    );
    expect(hits.map((h) => h._id)).toEqual([ids.listing]);
  });

  it("accepts the reserved booking statuses and offer fields", async () => {
    const { t, ids } = await fixture();
    const found = await t.run(async (ctx) => {
      await ctx.db.insert("bookingInquiries", {
        listingId: ids.listing,
        tenantId: ids.tenant,
        landlordId: ids.owner,
        moveIn: 1,
        moveOut: 2,
        occupants: 1,
        pets: false,
        message: "",
        status: "offered",
        origin: "offer",
        offerMonthlyRateCents: 180000,
        offeredMoveIn: 1,
        offeredMoveOut: 2,
        expiresAt: 10,
        createdAt: 5,
        updatedAt: 5,
      });
      return ctx.db
        .query("bookingInquiries")
        .withIndex("by_status_expires", (q) => q.eq("status", "offered").lt("expiresAt", 11))
        .collect();
    });
    expect(found).toHaveLength(1);
  });

  it("keeps check-in instructions and cancellation policy out of owner edits and public views", () => {
    const edited = validateListingDetails({
      ...emptyListingDetails(),
      checkInInstructions: "Code 1234",
      cancellationPolicy: "strict",
    });
    expect(edited).not.toHaveProperty("checkInInstructions");
    expect(edited).not.toHaveProperty("cancellationPolicy");
    const view = publicListingDetail({
      details: { ...emptyListingDetails(), checkInInstructions: "Code 1234" },
    } as never);
    expect(view.details).not.toHaveProperty("checkInInstructions");
  });
});

describe("1B stubs keep their final signatures", () => {
  it("admin functions require a platform admin", async () => {
    const { admin, tenant, t, ids } = await fixture();
    for (const call of [
      () => tenant.query(api.admin.overview, {}),
      () => tenant.query(api.admin.auditLog, { paginationOpts: page }),
      () => tenant.query(api.admin.users, { paginationOpts: page }),
      () => tenant.query(api.admin.listings, { paginationOpts: page }),
      () => tenant.query(api.admin.bookings, { paginationOpts: page }),
      () => tenant.query(api.admin.waitlist, { paginationOpts: page }),
    ])
      await expect(call()).rejects.toThrow("Platform admin access required.");
    await expect(t.query(api.admin.overview, {})).rejects.toThrow(
      "Please sign in to continue.",
    );
    expect(await admin.query(api.admin.overview, {})).toMatchObject({
      pendingListings: 0,
    });
    expect(
      (await admin.query(api.admin.auditLog, { paginationOpts: page })).page,
    ).toEqual([]);
    // Implemented by area E; a too-short reason is still refused before any write.
    await expect(
      admin.mutation(api.admin.suspendUser, { userId: ids.tenant, reason: "x" }),
    ).rejects.toThrow("Give a reason");
  });

  it("notification, media, realtime and inquiry stubs are inert", async () => {
    const { t, tenant, ids } = await fixture();
    expect(
      (await tenant.query(api.notifications.list, { paginationOpts: page })).page,
    ).toEqual([]);
    expect(await tenant.query(api.notifications.unreadCount, {})).toBe(0);
    expect(
      await tenant.action(api.media.createVideoUpload, { listingId: ids.listing }),
    ).toEqual({ enabled: false });
    expect(await t.query(api.media.forListing, { listingId: ids.listing })).toEqual([]);
    expect(await tenant.query(api.realtime.capability, {})).toBeNull();
    expect(await t.mutation(internal.inquiries.expireStale, {})).toBe(0);
    const error = await tenant
      .mutation(api.notifications.markAllRead, {})
      .catch((e: unknown) => e);
    expect(isUserError(error)).toBe(true);
  });

  it("user-scoped stubs already refuse signed-out callers", async () => {
    const { t, ids } = await fixture();
    const signedOut = "Please sign in to continue.";
    await expect(
      t.action(api.media.createVideoUpload, { listingId: ids.listing }),
    ).rejects.toThrow(signedOut);
    const videoId = await t.run((ctx) =>
      ctx.db.insert("listingVideos", {
        listingId: ids.listing,
        ownerId: ids.owner,
        muxUploadId: "upload",
        status: "waiting_upload",
        createdAt: 0,
        updatedAt: 0,
      }),
    );
    await expect(t.action(api.media.deleteVideo, { videoId })).rejects.toThrow(
      signedOut,
    );
    await expect(t.mutation(api.notifications.markAllRead, {})).rejects.toThrow(
      signedOut,
    );
    const notificationId = await t.run((ctx) =>
      ctx.db.insert("notifications", {
        userId: ids.tenant,
        kind: "message",
        title: "Hello",
        read: false,
        createdAt: 0,
      }),
    );
    await expect(
      t.mutation(api.notifications.markRead, { id: notificationId }),
    ).rejects.toThrow(signedOut);
  });

  it("routes /mux/webhook and /ical/<token>.ics to their stubs", async () => {
    const { t } = await fixture();
    const mux = await t.fetch("/mux/webhook", { method: "POST", body: "{}" });
    expect(mux.status).toBe(503);
    const ical = await t.fetch("/ical/abc.ics", { method: "GET" });
    expect(ical.status).toBe(404);
    expect(await ical.text()).toBe("Calendar not found");
  });

  it("schedules expiry every 15 minutes and rate-limit pruning daily", () => {
    const jobs = Object.values(
      (crons as unknown as { crons: Record<string, { name: string; schedule: { type: string; minutes?: number; hours?: number } }> }).crons,
    );
    expect(jobs.find((j) => j.name === "inquiries:expireStale")?.schedule).toMatchObject({
      type: "interval",
      minutes: 15,
    });
    expect(jobs.find((j) => j.name === "maintenance:pruneRateLimits")?.schedule).toMatchObject({
      type: "interval",
      hours: 24,
    });
  });
});
