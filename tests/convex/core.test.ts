import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { parseIntent } from "../../lib/intent";
import { asUser, makeT } from "./setup";

type T = ReturnType<typeof makeT>;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.ADMIN_EMAILS;
});

const baseListing = {
  title: "Sunny place",
  description: "A bright, furnished home for monthly stays.",
  city: "Phoenix",
  state: "AZ",
  zip: "85001",
  address: "123 Secret St",
  price: 2000,
  bedrooms: 2,
  bathrooms: 1,
  propertyType: "Apartment",
  amenities: ["WiFi"],
  photos: ["https://images.unsplash.com/1.jpg"],
  petFriendly: false,
  utilitiesIncluded: false,
  parkingIncluded: false,
  availableFrom: Date.UTC(2027, 0, 1),
};

async function setup(t: T) {
  const host = await asUser(t, { clerkId: "host", role: "landlord" });
  const admin = await asUser(t, { clerkId: "admin", role: "admin" });
  const guest = await asUser(t, { clerkId: "guest", role: "tenant" });
  return { host, admin, guest };
}

async function createApproved(
  t: T,
  host: Awaited<ReturnType<typeof asUser>>,
  admin: Awaited<ReturnType<typeof asUser>>,
  overrides: Partial<typeof baseListing> & { tags?: string[] } = {}
) {
  const id = await host.client.mutation(api.listings.create, { ...baseListing, ...overrides });
  await admin.client.mutation(api.listings.approveListing, { id });
  return id;
}

describe("users", () => {
  test("store creates from identity, upserts, and promotes ADMIN_EMAILS", async () => {
    const t = makeT();
    process.env.ADMIN_EMAILS = "Boss@Example.com, other@x.dev";
    const boss = t.withIdentity({ subject: "clerk_boss", email: "boss@example.com", name: "Big Boss" });
    const id = await boss.mutation(api.users.store, {});
    const me = await boss.query(api.users.me, {});
    expect(me?._id).toBe(id);
    expect(me?.role).toBe("admin");
    expect(me?.email).toBe("boss@example.com");
    const auditRows = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(auditRows.some((r) => r.action === "user.promote_admin_bootstrap")).toBe(true);

    // Upsert: same subject, no duplicate row; name refresh from identity.
    const again = t.withIdentity({ subject: "clerk_boss", email: "boss@example.com", name: "Boss Renamed" });
    expect(await again.mutation(api.users.store, {})).toBe(id);
    const users = await t.run((ctx) => ctx.db.query("users").collect());
    expect(users).toHaveLength(1);
    expect(users[0].name).toBe("Boss Renamed");

    // Non-listed email stays tenant.
    const pleb = t.withIdentity({ subject: "clerk_pleb", email: "pleb@example.com", name: "Pleb" });
    await pleb.mutation(api.users.store, {});
    expect((await pleb.query(api.users.me, {}))?.role).toBe("tenant");
  });

  test("store applies a referral code on first create only", async () => {
    const t = makeT();
    const referrer = await asUser(t, { clerkId: "ref" });
    const code = await referrer.client.mutation(api.referrals.getOrCreateCode, {});
    const newbie = t.withIdentity({ subject: "new", email: "new@x.dev", name: "New Person" });
    const newId = await newbie.mutation(api.users.store, { referralCode: code.toLowerCase() });
    const rows = await t.run((ctx) => ctx.db.query("referrals").collect());
    expect(rows.find((r) => r.referredUserId === newId)?.referrerId).toBe(referrer.id);
    const stats = await referrer.client.query(api.referrals.getMyStats, {});
    expect(stats?.totalReferrals).toBe(1);
    expect(stats?.referrals[0].firstName).toBe("New");
  });

  test("updateProfile cannot set verification and validates input", async () => {
    const t = makeT();
    const { guest } = await setup(t);
    await expect(
      guest.client.mutation(api.users.updateProfile, { linkedinVerified: true } as never)
    ).rejects.toThrow();
    await guest.client.mutation(api.users.updateProfile, { bio: "  Hello  ", phone: "+1 555 123 4567" });
    const me = await guest.client.query(api.users.me, {});
    expect(me?.bio).toBe("Hello");
    expect(me?.linkedinVerified).toBeUndefined();
    expect(me?.phoneVerified).toBe(false);
    await expect(guest.client.mutation(api.users.updateProfile, { bio: "x".repeat(1001) })).rejects.toThrow();
    await expect(
      guest.client.mutation(api.users.updateProfile, { profilePhoto: "javascript:alert(1)" })
    ).rejects.toThrow();
  });

  test("setMyRole switches tenant/landlord but never to admin; public profile hides PII", async () => {
    const t = makeT();
    const { guest } = await setup(t);
    await guest.client.mutation(api.users.setMyRole, { role: "landlord" });
    expect((await guest.client.query(api.users.me, {}))?.role).toBe("landlord");
    await expect(guest.client.mutation(api.users.setMyRole, { role: "admin" } as never)).rejects.toThrow();
    const pub = await t.query(api.users.getPublicProfile, { userId: guest.id });
    expect(pub).not.toBeNull();
    expect(JSON.stringify(pub)).not.toContain("@test.dev");
    expect(pub).not.toHaveProperty("clerkId");
    expect(await t.query(api.users.getByClerkId, { clerkId: "guest" })).toBeNull();
  });
});

describe("listings", () => {
  test("tenants cannot create listings; landlords create pending listings", async () => {
    const t = makeT();
    const { host, guest } = await setup(t);
    await expect(guest.client.mutation(api.listings.create, baseListing)).rejects.toThrow(/hosts/i);
    const id = await host.client.mutation(api.listings.create, baseListing);
    const doc = await t.run((ctx) => ctx.db.get(id));
    expect(doc?.status).toBe("pending");
    expect(doc?.landlordId).toBe(host.id);
    expect(doc?.searchText).toContain("Arizona");
  });

  test("getById hides pending listings from the public and address/PII always", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const id = await host.client.mutation(api.listings.create, baseListing);
    expect(await t.query(api.listings.getById, { id })).toBeNull();
    expect(await guest.client.query(api.listings.getById, { id })).toBeNull();
    const own = await host.client.query(api.listings.getById, { id });
    expect(own?.address).toBe("123 Secret St");

    await admin.client.mutation(api.listings.approveListing, { id });
    const pub = await t.query(api.listings.getById, { id });
    expect(pub).not.toBeNull();
    expect(pub).not.toHaveProperty("address");
    expect(pub).not.toHaveProperty("checkInInstructions");
    const json = JSON.stringify(pub);
    expect(json).not.toContain("123 Secret St");
    expect(json).not.toContain("host@test.dev");
    expect(json).not.toContain("clerkId");
    expect(pub?.host?.activeListingCount).toBe(1);
  });

  test("landlord cannot self-approve; admin approval goes live, audits and notifies", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const id = await host.client.mutation(api.listings.create, baseListing);
    await expect(host.client.mutation(api.listings.publish, { id })).rejects.toThrow(/approved/);
    await expect(host.client.mutation(api.listings.approveListing, { id })).rejects.toThrow(/Admin/);
    await admin.client.mutation(api.listings.approveListing, { id });
    const doc = await t.run((ctx) => ctx.db.get(id));
    expect(doc?.status).toBe("active");
    expect(doc?.approvedAt).toBeTypeOf("number");
    expect(doc?.alertsSentAt).toBeTypeOf("number");
    const audits = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(audits.some((a) => a.action === "listing.approve" && a.targetId === id)).toBe(true);
    const notes = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(notes.some((n) => n.userId === host.id && n.type === "listing_approved")).toBe(true);

    // unpublish -> publish works for an approved listing
    await host.client.mutation(api.listings.unpublish, { id });
    await host.client.mutation(api.listings.publish, { id });
    expect((await t.run((ctx) => ctx.db.get(id)))?.status).toBe("active");
  });

  test("content edits on a live listing send it back to review", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const id = await createApproved(t, host, admin);
    const res = await host.client.mutation(api.listings.update, { id, price: 2100 });
    expect(res.status).toBe("active");
    const res2 = await host.client.mutation(api.listings.update, { id, title: "New title here" });
    expect(res2.status).toBe("pending");
    await host.client.mutation(api.listings.unpublish, { id }).catch(() => undefined);
    await expect(host.client.mutation(api.listings.publish, { id })).rejects.toThrow();
  });

  test("optional numeric fields can be cleared, and photos must use allowed hosts", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const id = await createApproved(t, host, admin);
    await host.client.mutation(api.listings.update, { id, maxStay: 6, cleaningFee: 150 });
    let l = await t.run((ctx) => ctx.db.get(id));
    expect(l?.maxStay).toBe(6);
    await host.client.mutation(api.listings.update, { id, clear: ["maxStay", "cleaningFee"] });
    l = await t.run((ctx) => ctx.db.get(id));
    expect(l?.maxStay).toBeUndefined();
    expect(l?.cleaningFee).toBeUndefined();
    expect(l?.status).toBe("active");
    await expect(host.client.mutation(api.listings.update, { id, maxStay: 3, clear: ["maxStay"] })).rejects.toThrow(
      /both set and clear/
    );
    await expect(
      host.client.mutation(api.listings.update, { id, photos: ["https://evil.example.com/x.jpg"] })
    ).rejects.toThrow(/allowed image host/);
  });

  test("reject requires admin + reason; deleteListing cascades saved rows", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const id = await createApproved(t, host, admin);
    await guest.client.mutation(api.saved.save, { listingId: id });
    await expect(host.client.mutation(api.listings.rejectListing, { id, reason: "x" })).rejects.toThrow();
    await expect(admin.client.mutation(api.listings.rejectListing, { id, reason: "  " })).rejects.toThrow();
    await admin.client.mutation(api.listings.rejectListing, { id, reason: "Photos are blurry" });
    expect((await t.run((ctx) => ctx.db.get(id)))?.rejectionReason).toBe("Photos are blurry");
    await expect(guest.client.mutation(api.listings.deleteListing, { id })).rejects.toThrow();
    await host.client.mutation(api.listings.deleteListing, { id });
    const saved = await t.run((ctx) => ctx.db.query("savedListings").collect());
    expect(saved).toHaveLength(0);
  });

  test("recordView writes daily rollups, rate-limited per session, never patches the listing", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const id = await createApproved(t, host, admin);
    expect(await guest.client.mutation(api.listings.recordView, { listingId: id, sessionKey: "session-abc-123" })).toEqual({ counted: true });
    expect(await guest.client.mutation(api.listings.recordView, { listingId: id, sessionKey: "session-abc-123" })).toEqual({ counted: false });
    await t.mutation(api.listings.recordView, { listingId: id, sessionKey: "session-xyz-999" });
    const rows = await t.run((ctx) => ctx.db.query("listingViews").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].count).toBe(2);
    expect((await t.run((ctx) => ctx.db.get(id)))?.views).toBe(0);
  });
});

describe("search", () => {
  async function seed(t: T) {
    const { host, admin, guest } = await setup(t);
    const azCabin = await createApproved(t, host, admin, {
      title: "Hideaway near Flagstaff",
      description: "Quiet place among the pines with a wood stove.",
      city: "Flagstaff",
      state: "AZ",
      zip: "86001",
      propertyType: "Cabin",
      price: 1800,
      bedrooms: 2,
      tags: ["style:rustic", "season:winter"],
    });
    const azApt = await createApproved(t, host, admin, {
      title: "Downtown Phoenix apartment",
      description: "High-rise unit close to the hospital district.",
      city: "Phoenix",
      state: "AZ",
      propertyType: "Apartment",
      price: 2500,
      bedrooms: 1,
    });
    const coCabin = await createApproved(t, host, admin, {
      title: "Mountain retreat",
      description: "Classic log home near the slopes.",
      city: "Breckenridge",
      state: "CO",
      zip: "80424",
      propertyType: "Cabin",
      price: 3200,
      bedrooms: 3,
      tags: ["style:rustic", "season:winter"],
    });
    return { host, admin, guest, azCabin, azApt, coCabin };
  }

  test("intent query returns the Arizona cabin first and excludes Colorado", async () => {
    const t = makeT();
    const { azCabin, coCabin } = await seed(t);
    const intent = parseIntent("rustic winter cabin in Arizona");
    expect(intent.state).toBe("AZ");
    const res = await t.query(api.listings.search, { intent });
    expect(res.results[0]?._id).toBe(azCabin);
    expect(res.results.map((r) => r._id)).not.toContain(coCabin);
    expect(res.results[0]).not.toHaveProperty("address");
    expect(res.facets.propertyTypes[0]).toEqual({ type: "Cabin", count: 1 });

    const byQ = await t.query(api.listings.searchByQuery, { q: "rustic winter cabin in Arizona" });
    expect(byQ.intent.state).toBe("AZ");
    expect(byQ.results[0]?._id).toBe(azCabin);
  });

  test("falls back to the structured index when text search finds nothing", async () => {
    const t = makeT();
    const { host } = await setup(t);
    // Legacy rows (pre-backfill) have no searchText, so the text index cannot see them.
    const legacy = await t.run((ctx) =>
      ctx.db.insert("listings", {
        ...baseListing,
        landlordId: host.id,
        city: "Prescott",
        propertyType: "Cabin",
        tags: ["style:rustic"],
        minStay: 1,
        status: "active",
        createdAt: Date.now(),
        views: 0,
      })
    );
    await t.run((ctx) =>
      ctx.db.insert("listings", {
        ...baseListing,
        landlordId: host.id,
        state: "CO",
        propertyType: "Cabin",
        tags: ["style:rustic"],
        minStay: 1,
        status: "active",
        createdAt: Date.now(),
        views: 0,
      })
    );
    const res = await t.query(api.listings.search, { intent: parseIntent("rustic winter cabin in Arizona") });
    expect(res.results.map((r) => r._id)).toEqual([legacy]);

    // Tags-only query with no text hits requires tag overlap in the fallback.
    const tagsOnly = await t.query(api.listings.search, { intent: { tags: ["setting:beach"], text: "zzqx" } });
    expect(tagsOnly.total).toBe(0);

    // After backfill the legacy row is reachable through the text index too.
    await t.mutation(internal.listings.backfillSearchText, {});
    const doc = await t.run((ctx) => ctx.db.get(legacy));
    expect(doc?.searchText).toContain("Rustic");
  });

  test("price and bedroom filters", async () => {
    const t = makeT();
    const { azCabin, azApt, coCabin } = await seed(t);
    const cheap = await t.query(api.listings.search, { intent: { tags: [], maxPrice: 2000 } });
    expect(cheap.results.map((r) => r._id)).toEqual([azCabin]);
    const big = await t.query(api.listings.search, { intent: { tags: [], bedrooms: 2, sort: "price_desc" } });
    expect(big.results.map((r) => r._id)).toEqual([coCabin, azCabin]);
    const ranged = await t.query(api.listings.search, { intent: { tags: [], minPrice: 2100, maxPrice: 3000 } });
    expect(ranged.results.map((r) => r._id)).toEqual([azApt]);
    const paged = await t.query(api.listings.search, { intent: { tags: [] }, pageSize: 2 });
    expect(paged.results).toHaveLength(2);
    expect(paged.total).toBe(3);
    expect(paged.hasMore).toBe(true);
  });

  test("pending listings never appear in search", async () => {
    const t = makeT();
    const { host } = await setup(t);
    await host.client.mutation(api.listings.create, { ...baseListing, propertyType: "Cabin" });
    const res = await t.query(api.listings.search, { intent: { tags: [], text: "Sunny" } });
    expect(res.total).toBe(0);
  });
});

describe("saved + saved searches", () => {
  test("saved listings are caller-scoped", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const id = await createApproved(t, host, admin);
    const other = await asUser(t, { clerkId: "other" });
    await guest.client.mutation(api.saved.save, { listingId: id });
    expect(await guest.client.query(api.saved.isSaved, { listingId: id })).toBe(true);
    expect(await other.client.query(api.saved.isSaved, { listingId: id })).toBe(false);
    expect(await other.client.query(api.saved.getSaved, {})).toEqual([]);
    expect(await t.query(api.saved.getSaved, {})).toEqual([]);
    await expect(t.mutation(api.saved.save, { listingId: id })).rejects.toThrow(/Not authenticated/);
    const mine = await guest.client.query(api.saved.getSaved, {});
    expect(mine).toHaveLength(1);
    expect(mine[0].listing?._id).toBe(id);
    await other.client.mutation(api.saved.unsave, { listingId: id }); // no-op for someone else's save
    expect(await guest.client.query(api.saved.isSaved, { listingId: id })).toBe(true);
  });

  test("saved searches are owner-only and alert matching uses search semantics", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const ssId = await guest.client.mutation(api.savedSearches.save, {
      name: "AZ cabins",
      intent: parseIntent("cabin in Arizona under $2,500"),
      emailAlerts: true,
    });
    const other = await asUser(t, { clerkId: "other" });
    await expect(other.client.mutation(api.savedSearches.remove, { id: ssId })).rejects.toThrow();
    expect(await other.client.query(api.savedSearches.getMine, {})).toEqual([]);

    const match = await createApproved(t, host, admin, { propertyType: "Cabin", price: 1900 });
    const miss = await createApproved(t, host, admin, { propertyType: "Cabin", state: "CO", price: 1900 });
    const hit = await t.query(internal.savedSearches.alertMatchesPage, {
      listingId: match,
      paginationOpts: { cursor: null, numItems: 50 },
    });
    expect(hit.matches.map((m) => m.savedSearchId)).toEqual([ssId]);
    const none = await t.query(internal.savedSearches.alertMatchesPage, {
      listingId: miss,
      paginationOpts: { cursor: null, numItems: 50 },
    });
    expect(none.matches).toHaveLength(0);

    // Run the scheduled alert pipeline end to end (mailer no-ops without RESEND_API_KEY).
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const row = await t.run((ctx) => ctx.db.get(ssId));
    expect(row?.lastAlertedAt).toBeTypeOf("number");
  });
});

describe("other modules", () => {
  test("housing requests: hosts see first name only; tenants cannot list", async () => {
    const t = makeT();
    const { host, guest } = await setup(t);
    await guest.client.mutation(api.housingRequests.create, {
      city: "Phoenix",
      state: "arizona",
      moveInDate: Date.now() + 10 * 86400000,
      duration: 3,
      maxBudget: 2000,
      bedrooms: 1,
      petFriendly: true,
      description: "Travel nurse",
    });
    await expect(
      guest.client.query(api.housingRequests.getOpen, { paginationOpts: { cursor: null, numItems: 10 } })
    ).rejects.toThrow();
    const res = await host.client.query(api.housingRequests.getOpen, {
      paginationOpts: { cursor: null, numItems: 10 },
      state: "AZ",
    });
    expect(res.page).toHaveLength(1);
    expect(res.page[0].state).toBe("AZ");
    expect(res.page[0]).not.toHaveProperty("userId");
    expect(res.page[0].requester.firstName).toBe("guest");
  });

  test("availability: owner-only writes; public read omits notes", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const id = await createApproved(t, host, admin);
    const start = Date.now() + 86400000;
    await expect(
      guest.client.mutation(api.availability.addBlock, { listingId: id, startDate: start, endDate: start + 86400000 })
    ).rejects.toThrow();
    await expect(
      host.client.mutation(api.availability.addBlock, { listingId: id, startDate: start, endDate: start })
    ).rejects.toThrow();
    await host.client.mutation(api.availability.addBlock, {
      listingId: id,
      startDate: start,
      endDate: start + 3 * 86400000,
      note: "Family visit",
    });
    const pub = await t.query(api.availability.getByListing, { listingId: id });
    expect(pub).toHaveLength(1);
    expect(JSON.stringify(pub)).not.toContain("Family visit");
    const own = await host.client.query(api.availability.getByListing, { listingId: id });
    expect(JSON.stringify(own)).toContain("Family visit");
  });

  test("host analytics only covers the caller and uses real rows", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const id = await createApproved(t, host, admin);
    await guest.client.mutation(api.saved.save, { listingId: id });
    await guest.client.mutation(api.listings.recordView, { listingId: id, sessionKey: "abcdefgh123" });
    const stats = await host.client.query(api.analytics.getListingStats, { days: 7 });
    expect(stats?.views).toBe(1);
    expect(stats?.saves).toBe(1);
    expect(stats?.viewsByDay).toHaveLength(7);
    const guestStats = await guest.client.query(api.analytics.getListingStats, {});
    expect(guestStats?.totalListings).toBe(0);
    expect(await t.query(api.analytics.getListingStats, {})).toBeNull();
  });

  test("files and payments require identity", async () => {
    const t = makeT();
    const { guest } = await setup(t);
    await expect(t.mutation(api.files.generateUploadUrl, {})).rejects.toThrow(/Not authenticated/);
    expect(await guest.client.mutation(api.files.generateUploadUrl, {})).toBeTypeOf("string");
    expect(await t.query(api.payments.getPaymentsByUser, {})).toEqual([]);
    expect(await t.query(api.payments.getActiveSubscription, {})).toBeNull();
  });

  test("expireFeatured clears only expired boosts", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const a = await createApproved(t, host, admin);
    const b = await createApproved(t, host, admin);
    const now = Date.now();
    await t.run(async (ctx) => {
      await ctx.db.patch(a, { featured: true, featuredUntil: now - 1000 });
      await ctx.db.patch(b, { featured: true, featuredUntil: now + 86400000 });
    });
    await t.mutation(internal.listings.expireFeatured, {});
    expect((await t.run((ctx) => ctx.db.get(a)))?.featured).toBe(false);
    expect((await t.run((ctx) => ctx.db.get(b)))?.featured).toBe(true);
    const featured = await t.query(api.listings.getFeatured, {});
    expect(featured[0]._id).toBe(b as Id<"listings">);
  });
});

describe("review regressions", () => {
  test("deleteFile: a non-admin cannot delete another user's blob by referencing its URL", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob(["victim"])));
    const url = (await t.run((ctx) => ctx.storage.getUrl(storageId)))!;
    await createApproved(t, host, admin, { photos: [url, "https://images.unsplash.com/2.jpg"] });
    // Attacker points their own profile photo at the victim's file, then "deletes" it.
    await guest.client.mutation(api.users.updateProfile, { profilePhoto: url });
    const res = await guest.client.mutation(api.files.deleteFile, { storageId });
    expect(res).toEqual({ deleted: false, detached: true });
    expect(await t.run((ctx) => ctx.storage.getUrl(storageId))).not.toBeNull();
    expect((await guest.client.query(api.users.me, {}))?.profilePhoto).toBeUndefined();
    // Admin delete removes the blob.
    expect((await admin.client.mutation(api.files.deleteFile, { storageId })).deleted).toBe(true);
    expect(await t.run((ctx) => ctx.storage.getUrl(storageId))).toBeNull();
  });

  test("expireFeatured ignores open-ended boosts and does not reschedule forever", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const a = await createApproved(t, host, admin);
    await t.run(async (ctx) => {
      await ctx.db.patch(a, { featured: true, featuredUntil: undefined });
    });
    const res = await t.mutation(internal.listings.expireFeatured, {});
    expect(res.cleared).toBe(0);
    expect((await t.run((ctx) => ctx.db.get(a)))?.featured).toBe(true);
  });

  test("availability: a long booked stay that started over a year ago is still shown", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const id = await createApproved(t, host, admin);
    const now = Date.now();
    await t.run((ctx) =>
      ctx.db.insert("availabilityBlocks", {
        listingId: id,
        startDate: now - 500 * 86400000,
        endDate: now + 200 * 86400000,
        type: "booked",
        createdAt: now,
      })
    );
    const pub = await t.query(api.availability.getByListing, { listingId: id });
    expect(pub).toHaveLength(1);
    expect(pub[0].type).toBe("booked");
  });

  test("deleteListing refuses while a booking request is open", async () => {
    const t = makeT();
    const { host, admin, guest } = await setup(t);
    const id = await createApproved(t, host, admin);
    const now = Date.now();
    await t.run((ctx) =>
      ctx.db.insert("bookings", {
        listingId: id,
        guestId: guest.id,
        hostId: host.id,
        status: "requested",
        checkIn: now,
        checkOut: now + 30 * 86400000,
        guests: 1,
        pets: false,
        monthlyRate: 2000,
        totalEstimate: 2000,
        message: "hi",
        createdAt: now,
        updatedAt: now,
      })
    );
    await expect(host.client.mutation(api.listings.deleteListing, { id })).rejects.toThrow(/open booking/);
  });

  test("update drops system tags derived from removed amenities", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const id = await createApproved(t, host, admin, { amenities: ["Pool", "WiFi"] });
    expect((await t.run((ctx) => ctx.db.get(id)))?.tags).toContain("feature:pool");
    await host.client.mutation(api.listings.update, { id, amenities: ["WiFi"] });
    const tags = (await t.run((ctx) => ctx.db.get(id)))?.tags ?? [];
    expect(tags).not.toContain("feature:pool");
    expect(tags).toContain("feature:fast-wifi");
  });

  test("public cards coarsen coordinates; the owner sees exact ones", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const id = await host.client.mutation(api.listings.create, { ...baseListing, lat: 33.448377, lng: -112.074037 });
    await admin.client.mutation(api.listings.approveListing, { id });
    const pub = await t.query(api.listings.getById, { id });
    expect(pub?.lat).toBe(33.45);
    expect(pub?.lng).toBe(-112.07);
    const own = await host.client.query(api.listings.getById, { id });
    expect(own?.lat).toBe(33.448377);
  });

  test("feature payment on a deleted listing completes without throwing; boosts stack", async () => {
    const t = makeT();
    const { host, admin } = await setup(t);
    const keep = await createApproved(t, host, admin);
    const gone = await createApproved(t, host, admin);
    const now = Date.now();
    await t.run(async (ctx) => {
      await ctx.db.patch(keep, { featured: true, featuredUntil: now + 10 * 86400000 });
      for (const [checkout, listingId] of [["c_keep", keep], ["c_gone", gone]] as const) {
        await ctx.db.insert("payments", {
          userId: host.id,
          creemCheckoutId: checkout,
          productId: "p",
          purpose: "feature_listing",
          listingId,
          amountCents: 2900,
          currency: "USD",
          status: "pending",
          createdAt: now,
        });
      }
    });
    await host.client.mutation(api.listings.deleteListing, { id: gone });
    const r = await t.mutation(internal.payments.applyCheckoutCompleted, { creemCheckoutId: "c_gone", amountCents: 3100 });
    expect(r.ok).toBe(true);
    await t.mutation(internal.payments.applyCheckoutCompleted, { creemCheckoutId: "c_keep" });
    const l = await t.run((ctx) => ctx.db.get(keep));
    expect(l?.featuredUntil).toBe(now + 40 * 86400000);
  });
});
