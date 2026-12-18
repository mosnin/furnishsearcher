import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { makeT, asUser } from "./setup";

const page = { numItems: 20, cursor: null };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2027, 0, 5, 15));
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.MUX_WEBHOOK_SECRET;
});

async function setup() {
  const t = makeT();
  const admin = await asUser(t, { clerkId: "admin", role: "admin" });
  const host = await asUser(t, { clerkId: "host", role: "landlord" });
  const guest = await asUser(t, { clerkId: "guest", role: "tenant" });
  const listingId = await t.run((ctx) =>
    ctx.db.insert("listings", {
      landlordId: host.id,
      title: "Loft",
      description: "Bright",
      city: "Austin",
      state: "TX",
      zip: "78701",
      address: "9 Main",
      price: 2000,
      bedrooms: 1,
      bathrooms: 1,
      propertyType: "Apartment",
      amenities: [],
      photos: [],
      petFriendly: true,
      utilitiesIncluded: false,
      parkingIncluded: false,
      availableFrom: 0,
      minStay: 1,
      status: "active",
      createdAt: Date.now(),
      views: 0,
    })
  );
  return { t, admin, host, guest, listingId };
}

describe("admin authz", () => {
  test("every admin function rejects non-admins", async () => {
    const s = await setup();
    const c = s.guest.client;
    const calls: Promise<unknown>[] = [
      c.query(api.admin.overview, {}),
      c.query(api.admin.listUsers, { paginationOpts: page }),
      c.query(api.admin.listReports, { status: "open", paginationOpts: page }),
      c.query(api.admin.listWaitlist, { status: "waiting", paginationOpts: page }),
      c.query(api.admin.exportWaitlist, {}),
      c.query(api.admin.listInbound, { kind: "contact", status: "new", paginationOpts: page }),
      c.query(api.admin.listAuditLog, { paginationOpts: page }),
      c.query(api.admin.listBookings, { status: "requested", paginationOpts: page }),
      c.mutation(api.admin.setUserRole, { userId: s.guest.id, role: "admin" }),
      c.mutation(api.admin.suspendUser, { userId: s.host.id, reason: "x" }),
      c.mutation(api.admin.unsuspendUser, { userId: s.host.id }),
      c.mutation(api.admin.setVerification, { userId: s.guest.id, identityVerified: true }),
    ];
    for (const p of calls) await expect(p).rejects.toThrow(/Admin access required/);
    // Anonymous too
    await expect(s.t.query(api.admin.overview, {})).rejects.toThrow(/Not authenticated/);
  });

  test("overview, listUsers with email, role change audited, cannot demote self", async () => {
    const s = await setup();
    const o = await s.admin.client.query(api.admin.overview, {});
    expect(o.usersByRole.tenant.count).toBe(1);
    expect(o.listingsByStatus.active.count).toBe(1);
    expect(o.series).toHaveLength(30);
    expect(o.series[29].signups).toBe(3);

    const users = await s.admin.client.query(api.admin.listUsers, { search: "guest@test.dev", paginationOpts: page });
    expect(users.page).toHaveLength(1);
    expect(users.page[0].email).toBe("guest@test.dev");

    await expect(s.admin.client.mutation(api.admin.setUserRole, { userId: s.admin.id, role: "tenant" })).rejects.toThrow(
      /own role/
    );
    await s.admin.client.mutation(api.admin.setUserRole, { userId: s.guest.id, role: "landlord" });
    const log = await s.admin.client.query(api.admin.listAuditLog, { paginationOpts: page });
    expect(log.page[0].action).toBe("user.set_role");
    expect(log.page[0].actor?._id).toBe(s.admin.id);
  });

  test("suspending a host takes their active listings out of search", async () => {
    const s = await setup();
    await s.admin.client.mutation(api.admin.suspendUser, { userId: s.host.id, reason: "Fraud" });
    const listing = await s.t.run((ctx) => ctx.db.get(s.listingId));
    expect(listing?.status).toBe("inactive");
  });

  test("stale rate limit rows are pruned", async () => {
    const s = await setup();
    await s.t.run((ctx) => ctx.db.insert("rateLimits", { key: "old", windowStart: Date.now() - 5 * 86400000, count: 3 }));
    await s.t.run((ctx) => ctx.db.insert("rateLimits", { key: "new", windowStart: Date.now(), count: 1 }));
    const removed = await s.t.mutation(internal.maintenance.pruneRateLimits, {});
    expect(removed).toBe(1);
  });

  test("suspended users cannot send messages or book", async () => {
    const s = await setup();
    const { conversationId } = await s.guest.client.mutation(api.messages.startConversation, {
      listingId: s.listingId,
      content: "Hi",
    });
    await s.admin.client.mutation(api.admin.suspendUser, { userId: s.guest.id, reason: "Spam" });
    await expect(s.guest.client.mutation(api.messages.send, { conversationId, content: "more spam" })).rejects.toThrow(
      /suspended/
    );
    await expect(
      s.guest.client.mutation(api.messages.startConversation, { listingId: s.listingId, content: "x" })
    ).rejects.toThrow(/suspended/);
    await s.admin.client.mutation(api.admin.unsuspendUser, { userId: s.guest.id });
    await expect(s.guest.client.mutation(api.messages.send, { conversationId, content: "sorry" })).resolves.toBeTruthy();
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });
});

describe("reports", () => {
  test("dedupe open report and resolve with deactivate_listing", async () => {
    const s = await setup();
    const a = await s.guest.client.mutation(api.reports.create, {
      targetType: "listing",
      targetId: s.listingId,
      reason: "scam",
      details: "Asked for wire transfer",
    });
    const b = await s.guest.client.mutation(api.reports.create, { targetType: "listing", targetId: s.listingId, reason: "scam" });
    expect(b.duplicate).toBe(true);
    expect(b.reportId).toBe(a.reportId);
    await expect(
      s.guest.client.mutation(api.reports.create, { targetType: "listing", targetId: "nope", reason: "scam" })
    ).rejects.toThrow(/not found/);

    const open = await s.admin.client.query(api.admin.listReports, { status: "open", paginationOpts: page });
    expect(open.page).toHaveLength(1);
    expect(open.page[0].target?.kind).toBe("listing");

    await expect(
      s.admin.client.mutation(api.admin.resolveReport, {
        reportId: a.reportId,
        resolution: "Not a scam",
        action: "deactivate_listing",
        dismiss: true,
      })
    ).rejects.toThrow(/dismissed/);
    await s.admin.client.mutation(api.admin.resolveReport, {
      reportId: a.reportId,
      resolution: "Confirmed scam",
      action: "deactivate_listing",
    });
    const listing = await s.t.run((ctx) => ctx.db.get(s.listingId));
    expect(listing?.status).toBe("inactive");
    const resolved = await s.admin.client.query(api.admin.listReports, { status: "resolved", paginationOpts: page });
    expect(resolved.page).toHaveLength(1);
  });

  test("hide/unhide review recomputes rating", async () => {
    const s = await setup();
    const reviewId = await s.t.run(async (ctx) => {
      const id = await ctx.db.insert("reviews", {
        listingId: s.listingId,
        landlordId: s.host.id,
        reviewerId: s.guest.id,
        rating: 2,
        comment: "legacy",
        createdAt: Date.now(),
      });
      return id;
    });
    await s.admin.client.mutation(api.admin.hideReview, { reviewId, reason: "abusive" });
    let l = await s.t.run((ctx) => ctx.db.get(s.listingId));
    expect(l?.ratingCount).toBe(0);
    expect((await s.guest.client.query(api.reviews.byListing, { listingId: s.listingId, paginationOpts: page })).page).toHaveLength(0);
    await s.admin.client.mutation(api.admin.unhideReview, { reviewId });
    l = await s.t.run((ctx) => ctx.db.get(s.listingId));
    expect(l?.ratingCount).toBe(1);
    expect(l?.ratingAvg).toBe(2);
  });
});

describe("waitlist + inbound", () => {
  test("waitlist dedupes by normalized email", async () => {
    const s = await setup();
    const first = await s.t.mutation(internal.waitlist.joinInternal, { email: "  Ann@Example.com ", role: "guest" });
    expect(first).toMatchObject({ alreadyJoined: false, email: "ann@example.com" });
    vi.setSystemTime(Date.now() + 1000);
    const second = await s.t.action(api.waitlist.join, { email: "bob@example.com", role: "host" });
    expect(second).toEqual({ position: 2, total: 2 });
    vi.setSystemTime(Date.now() + 1000);
    const again = await s.t.action(api.waitlist.join, { email: "ann@example.com", role: "host" });
    // A repeat join is indistinguishable from a new one (no enumeration).
    expect(again).toEqual({ position: 2, total: 2 });
    expect(await s.t.query(internal.waitlist.positionOf, { createdAt: first.createdAt })).toEqual({ position: 1, total: 2 });
    await expect(s.t.mutation(internal.waitlist.joinInternal, { email: "not-an-email", role: "guest" })).rejects.toThrow(
      /valid email/
    );
    expect(await s.t.query(api.waitlist.stats, {})).toEqual({ total: 2, capped: false });

    const list = await s.admin.client.query(api.admin.listWaitlist, { status: "waiting", paginationOpts: page });
    expect(list.page).toHaveLength(2);
    await s.admin.client.mutation(api.admin.inviteWaitlist, { id: list.page[0]._id });
    const exp = await s.admin.client.query(api.admin.exportWaitlist, { status: "invited" });
    expect(exp.rows).toHaveLength(1);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test("public join action works without Turnstile configured", async () => {
    const s = await setup();
    const res = await s.t.action(api.waitlist.join, { email: "zed@example.com", role: "both" });
    expect(res).toEqual({ position: 1, total: 1 });
    await s.t.action(api.inbound.submit, { kind: "contact", email: "zed@example.com", message: "Hello there" });
    await expect(s.t.action(api.inbound.submit, { kind: "contact", email: "zed@example.com", message: " " })).rejects.toThrow(
      /empty/
    );
    const inbox = await s.admin.client.query(api.admin.listInbound, { kind: "contact", status: "new", paginationOpts: page });
    expect(inbox.page).toHaveLength(1);
    await s.admin.client.mutation(api.admin.markInboundHandled, { id: inbox.page[0]._id });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });
});

describe("http", () => {
  async function sign(secret: string, body: string, t: number) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${body}`));
    return Array.from(new Uint8Array(sig))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  test("health + Mux webhook signature verification and asset lifecycle", async () => {
    const s = await setup();
    const health = await s.t.fetch("/health", { method: "GET" });
    expect(health.status).toBe(200);

    const noSecret = await s.t.fetch("/mux/webhook", { method: "POST", body: "{}" });
    expect(noSecret.status).toBe(503);

    process.env.MUX_WEBHOOK_SECRET = "whsec_test";
    const videoId = await s.t.mutation(internal.media.recordUpload, {
      listingId: s.listingId,
      hostId: s.host.id,
      muxUploadId: "up_1",
    });
    const nowSec = Math.floor(Date.now() / 1000);
    const created = JSON.stringify({ type: "video.upload.asset_created", data: { id: "up_1", asset_id: "as_1" } });
    const bad = await s.t.fetch("/mux/webhook", {
      method: "POST",
      body: created,
      headers: { "mux-signature": `t=${nowSec},v1=${"0".repeat(64)}` },
    });
    expect(bad.status).toBe(401);
    const stale = await s.t.fetch("/mux/webhook", {
      method: "POST",
      body: created,
      headers: { "mux-signature": `t=${nowSec - 600},v1=${await sign("whsec_test", created, nowSec - 600)}` },
    });
    expect(stale.status).toBe(401);
    const ok = await s.t.fetch("/mux/webhook", {
      method: "POST",
      body: created,
      headers: { "mux-signature": `t=${nowSec},v1=${await sign("whsec_test", created, nowSec)}` },
    });
    expect(ok.status).toBe(200);
    expect((await s.t.run((ctx) => ctx.db.get(videoId)))?.status).toBe("processing");

    // Public sees nothing until ready; owner sees processing row.
    expect((await s.guest.client.query(api.media.getForListing, { listingId: s.listingId })).videos).toHaveLength(0);
    expect((await s.host.client.query(api.media.getForListing, { listingId: s.listingId })).videos).toHaveLength(1);

    const ready = JSON.stringify({
      type: "video.asset.ready",
      data: { id: "as_1", upload_id: "up_1", playback_ids: [{ id: "pb_1", policy: "public" }], duration: 12.5, aspect_ratio: "16:9" },
    });
    const r = await s.t.fetch("/mux/webhook", {
      method: "POST",
      body: ready,
      headers: { "mux-signature": `t=${nowSec},v1=${await sign("whsec_test", ready, nowSec)}` },
    });
    expect(r.status).toBe(200);
    const pub = await s.guest.client.query(api.media.getForListing, { listingId: s.listingId });
    expect(pub.videos).toEqual([expect.objectContaining({ playbackId: "pb_1", durationSec: 12.5, aspectRatio: "16:9" })]);
  });

  test("createVideoUpload degrades without Mux credentials", async () => {
    const s = await setup();
    const res = await s.host.client.action(api.media.createVideoUpload, { listingId: s.listingId });
    expect(res).toEqual({ enabled: false });
  });
});
