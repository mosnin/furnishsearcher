import {
  seedPublishedFixtures,
  approveFixtureEdit,
} from "./helpers/publication";
import type { FunctionReturnType } from "convex/server";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { DAY } from "../lib/stays";
import {
  performanceSeries,
  performanceCsv,
  metricRecorded,
} from "../lib/listing-performance";

const modules = import.meta.glob("../convex/**/*.ts");
const start = Date.UTC(2027, 2, 1),
  end = start + 60 * DAY;
const paginationOpts = { cursor: null, numItems: 20 };

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const makeUser = (authUserId: string, role: "tenant" | "landlord") =>
      ctx.db.insert("users", {
        authUserId,
        role,
        housingLeadEmailsEnabled: role === "landlord",
        notificationEmail: `${authUserId}@example.test`,
        notificationEmailVerifiedAt: Date.now(),
        notificationEmailExpiresAt: Date.now() + 30 * DAY,
        notificationEmailMode: "test",
        name: authUserId,
        email: `${authUserId}@example.test`,
        createdAt: 0,
        phone: "+15555550123",
        phoneVerified: true,
        phoneVerificationSource: "betterAuth",
        phoneVerificationMode: "test",
        phoneVerifiedAt: Date.now(),
        phoneVerificationExpiresAt: Date.now() + 30 * DAY,
      });
    const tenant = await makeUser("tenant", "tenant"),
      owner = await makeUser("owner", "landlord"),
      stranger = await makeUser("stranger", "landlord");
    const data = {
      landlordId: owner,
      title: "Quiet Austin home",
      description: "Synthetic fixture",
      city: "austin",
      state: "Texas",
      zip: "78701",
      address: "Private address",
      price: 1800,
      bedrooms: 2,
      bathrooms: 1,
      propertyType: "House",
      amenities: ["WiFi", "Washer/Dryer"],
      photos: [],
      petFriendly: true,
      utilitiesIncluded: true,
      parkingIncluded: true,
      availableFrom: start,
      minStay: 1,
      status: "active" as const,
      createdAt: 0,
      views: 0,
    };
    const listing = await ctx.db.insert("listings", data);
    const second = await ctx.db.insert("listings", {
      ...data,
      title: "Second home",
      city: "Round Rock",
    });
    const expensive = await ctx.db.insert("listings", { ...data, price: 5000 });
    return { tenant, owner, stranger, listing, second, expensive, data };
  });
  await seedPublishedFixtures(t);
  return {
    t,
    ids,
    tenant: t.withIdentity({ subject: "tenant" }),
    owner: t.withIdentity({ subject: "owner" }),
    stranger: t.withIdentity({ subject: "stranger" }),
    criteria: {
      city: "Austin",
      state: "TX",
      moveInDate: start,
      moveOutDate: end,
      duration: 2,
      maxBudget: 2000,
      bedrooms: 2,
      petFriendly: true,
      description: "Traveling for work",
      nearbyCities: ["Round Rock"],
      amenities: ["wifi"],
      utilitiesIncluded: true,
      parkingIncluded: true,
      propertyType: "House",
      occupants: 2,
      contactPreference: "platform" as const,
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-24T20:00:00Z"));
  vi.stubEnv("RESEND_API_KEY", "");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("housing request delivery", () => {
  it("previews and matches exact requirements, normalizes state/city, and deduplicates the owner inbox", async () => {
    const { t, ids, tenant, owner, stranger, criteria } = await fixture();
    const preview = await t.query(api.housingRequests.preview, {
      ...criteria,
      paginationOpts,
    });
    expect(preview.page.map((p) => p.listingId).sort()).toEqual(
      [ids.listing, ids.second].sort(),
    );
    const requestId = await tenant.mutation(api.housingRequests.create, {
      ...criteria,
      userId: ids.tenant,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const inbox = await owner.query(api.housingRequests.inbox, {
      paginationOpts,
    });
    expect(inbox.page).toHaveLength(1);
    expect(inbox.page[0].phone).toBeNull();
    expect(inbox.page[0].read).toBe(false);
    expect(
      (await stranger.query(api.housingRequests.inbox, { paginationOpts }))
        .page,
    ).toEqual([]);
    const mine = await tenant.query(api.housingRequests.getMine, {
      paginationOpts,
    });
    expect(mine.page[0]).toMatchObject({
      matchingStatus: "complete",
      matchedProperties: 2,
    });
    expect(
      (
        await owner.query(api.housingRequests.matchingProperties, {
          requestId,
          paginationOpts,
        })
      ).page,
    ).toHaveLength(2);
    await owner.mutation(api.housingRequests.markRead, {
      deliveryId: inbox.page[0].deliveryId,
    });
    expect(
      (await owner.query(api.housingRequests.inbox, { paginationOpts })).page[0]
        .read,
    ).toBe(true);
    await t.mutation(internal.housingRequests.scanRequest, {
      requestId,
      cursor: null,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (await owner.query(api.housingRequests.inbox, { paginationOpts })).page,
    ).toHaveLength(1);
    expect(
      (await tenant.query(api.housingRequests.getMine, { paginationOpts }))
        .page[0].matchedProperties,
    ).toBe(2);
    const delivery = await t.run((ctx) => ctx.db.get(inbox.page[0].deliveryId));
    expect(delivery?.emailStatus).toBe("unconfigured");
  });

  it("does not publish tenant requests or give unrelated owners access to their properties or replies", async () => {
    const { t, ids, tenant, stranger, criteria } = await fixture();
    const requestId = await tenant.mutation(api.housingRequests.create, {
      ...criteria,
      userId: ids.tenant,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    await expect(t.query(api.housingRequests.getOpen, {})).rejects.toThrow();
    expect(await stranger.query(api.housingRequests.getOpen, {})).toEqual([]);
    expect(
      (
        await stranger.query(api.housingRequests.matchingProperties, {
          requestId,
          paginationOpts,
        })
      ).page,
    ).toEqual([]);
    await expect(
      stranger.mutation(api.housingRequests.reply, {
        requestId,
        listingId: ids.listing,
        message: "Unauthorized",
      }),
    ).rejects.toThrow();
    await expect(
      stranger.mutation(api.housingRequests.close, { id: requestId }),
    ).rejects.toThrow();
    expect(
      (await stranger.query(api.housingRequests.getMine, { paginationOpts }))
        .page,
    ).toEqual([]);
  });

  it("opens the correct private conversation once and prevents unrelated messages", async () => {
    const { t, ids, tenant, owner, stranger, criteria } = await fixture();
    const requestId = await tenant.mutation(api.housingRequests.create, {
      ...criteria,
      userId: ids.tenant,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const args = {
      requestId,
      listingId: ids.listing,
      message: "Our home is available for your stay.",
    };
    const first = await owner.mutation(api.housingRequests.reply, args);
    expect(await owner.mutation(api.housingRequests.reply, args)).toBe(first);
    const messages = await t.run((ctx) => ctx.db.query("messages").collect());
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      senderId: ids.owner,
      receiverId: ids.tenant,
      listingId: ids.listing,
    });
    const conversations = await tenant.query(api.messages.getConversations, {
      userId: ids.tenant,
    });
    expect(conversations[0]._id).toBe(first);
    expect(conversations[0].tenantRead).toBe(false);
    expect(
      await stranger.query(api.messages.getMessages, {
        conversationId: messages[0].conversationId,
      }),
    ).toEqual([]);
    await expect(
      tenant.mutation(api.messages.sendMessage, {
        senderId: ids.tenant,
        receiverId: ids.stranger,
        listingId: ids.listing,
        content: "Wrong owner",
      }),
    ).rejects.toThrow("property owner");
  });

  it("rechecks dates, budget, listing state and request state before an owner can respond", async () => {
    const { t, ids, tenant, owner, criteria } = await fixture();
    const requestId = await tenant.mutation(api.housingRequests.create, {
      ...criteria,
      userId: ids.tenant,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const args = { requestId, listingId: ids.listing, message: "Available" };
    const blockId = await t.run((ctx) =>
      ctx.db.insert("availabilityBlocks", {
        listingId: ids.listing,
        startDate: start + DAY,
        endDate: start + 2 * DAY,
        type: "booked",
        createdAt: 0,
      }),
    );
    await expect(
      owner.mutation(api.housingRequests.reply, args),
    ).rejects.toThrow("no longer matches");
    expect(
      (
        await owner.query(api.housingRequests.matchingProperties, {
          requestId,
          paginationOpts,
        })
      ).page.map((p) => p.listingId),
    ).not.toContain(ids.listing);
    await owner.mutation(api.availability.removeBlock, { id: blockId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    await t.run((ctx) => ctx.db.patch(ids.listing, { price: 9999 }));
    await expect(
      owner.mutation(api.housingRequests.reply, args),
    ).rejects.toThrow("no longer matches");
    await t.run((ctx) =>
      ctx.db.patch(ids.listing, { price: 1800, status: "inactive" }),
    );
    await expect(
      owner.mutation(api.housingRequests.reply, args),
    ).rejects.toThrow("no longer matches");
    await t.run((ctx) => ctx.db.patch(ids.listing, { status: "active" }));
    await tenant.mutation(api.housingRequests.close, { id: requestId });
    await expect(
      owner.mutation(api.housingRequests.reply, args),
    ).rejects.toThrow("no longer matches");
  });

  it("only shares a phone when consent and verified ownership are both present", async () => {
    const { t, ids, tenant, owner, criteria } = await fixture();
    const requestId = await tenant.mutation(api.housingRequests.create, {
      ...criteria,
      contactPreference: "phone",
      userId: ids.tenant,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (
        await owner.query(api.housingRequests.leadContact, {
          requestId,
          listingId: ids.listing,
        })
      ).phone,
    ).toBe("+15555550123");
    await t.run((ctx) => ctx.db.patch(ids.tenant, { phoneVerified: false }));
    expect(
      (
        await owner.query(api.housingRequests.leadContact, {
          requestId,
          listingId: ids.listing,
        })
      ).phone,
    ).toBeNull();
    await expect(
      tenant.mutation(api.housingRequests.create, {
        ...criteria,
        contactPreference: "phone",
        userId: ids.tenant,
      }),
    ).rejects.toThrow("Verify your phone");
  });

  it("scans past the first page and delivers newly matching properties after a listing update", async () => {
    const { t, ids, tenant, owner, criteria } = await fixture();
    await t.run(async (ctx) => {
      await ctx.db.patch(ids.listing, { price: 5000 });
      await ctx.db.patch(ids.second, { price: 5000 });
      for (let i = 0; i < 85; i++)
        await ctx.db.insert("listings", {
          ...ids.data,
          city: i === 84 ? "Austin" : "Dallas",
          title: `Fixture ${i}`,
        });
    });
    await seedPublishedFixtures(t);
    const requestId = await tenant.mutation(api.housingRequests.create, {
      ...criteria,
      userId: ids.tenant,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const mine = await tenant.query(api.housingRequests.getMine, {
      paginationOpts,
    });
    expect(mine.page[0]).toMatchObject({
      matchedProperties: 1,
      matchingStatus: "complete",
    });
    await owner.mutation(api.listings.update, { id: ids.listing, price: 1800 });
    await approveFixtureEdit(t, ids.listing);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (
        await owner.query(api.housingRequests.matchingProperties, {
          requestId,
          paginationOpts,
        })
      ).page,
    ).toHaveLength(2);
    expect(
      (await owner.query(api.housingRequests.inbox, { paginationOpts })).page,
    ).toHaveLength(1);
  });

  it("allows agencies to create separate traveler requests atomically with independent dates", async () => {
    const { t, ids, tenant, criteria } = await fixture();
    const args = {
      ...criteria,
      userId: ids.tenant,
      agencyName: "Test staffing",
      travelers: [
        {
          name: "Traveler A",
          moveInDate: start,
          moveOutDate: end,
          workplace: "Hospital A",
        },
        {
          name: "Traveler B",
          moveInDate: start + 90 * DAY,
          moveOutDate: start + 120 * DAY,
          workplace: "Hospital B",
        },
      ],
    };
    const created = await tenant.mutation(
      api.housingRequests.createAgency,
      args,
    );
    expect(created).toHaveLength(2);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const requests = (
      await tenant.query(api.housingRequests.getMine, { paginationOpts })
    ).page;
    expect(requests.map((r) => r.travelerName).sort()).toEqual([
      "Traveler A",
      "Traveler B",
    ]);
    expect(
      requests.find((r) => r.travelerName === "Traveler B")?.moveInDate,
    ).toBe(start + 90 * DAY);
    await expect(
      tenant.mutation(api.housingRequests.createAgency, {
        ...args,
        travelers: [
          args.travelers[0],
          { ...args.travelers[1], moveOutDate: start },
        ],
      }),
    ).rejects.toThrow();
    expect(
      (await tenant.query(api.housingRequests.getMine, { paginationOpts }))
        .page,
    ).toHaveLength(2);
  });

  it("rejects spoofing, invalid dates and malformed criteria and supports fulfilled requests", async () => {
    const { t, ids, tenant, criteria } = await fixture();
    await expect(
      tenant.mutation(api.housingRequests.create, {
        ...criteria,
        userId: ids.owner,
      }),
    ).rejects.toThrow();
    for (const bad of [
      { maxBudget: -1 },
      { duration: 0 },
      { moveOutDate: start + DAY },
      { nearbyCities: Array.from({ length: 6 }, (_, i) => `City ${i}`) },
      { state: "Invalid" },
    ]) {
      await expect(
        tenant.mutation(api.housingRequests.create, {
          ...criteria,
          ...bad,
          userId: ids.tenant,
        }),
      ).rejects.toThrow();
    }
    const id = await tenant.mutation(api.housingRequests.create, {
      ...criteria,
      userId: ids.tenant,
    });
    await tenant.mutation(api.housingRequests.markFulfilled, { id });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (await tenant.query(api.housingRequests.getMine, { paginationOpts }))
        .page[0].status,
    ).toBe("fulfilled");
    expect(
      await t.run((ctx) => ctx.db.query("housingRequestDeliveries").collect()),
    ).toEqual([]);
  });
  it("honors owner occupancy rules and allows owners to clear that optional rule", async () => {
    const { t, ids, tenant, owner, criteria } = await fixture();
    await owner.mutation(api.listings.update, {
      id: ids.listing,
      maxOccupancy: 1,
    });
    await approveFixtureEdit(t, ids.listing);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (
        await t.query(api.housingRequests.preview, {
          ...criteria,
          paginationOpts,
        })
      ).page.map((p) => p.listingId),
    ).not.toContain(ids.listing);
    await expect(
      tenant.mutation(api.inquiries.create, {
        listingId: ids.listing,
        moveIn: start,
        moveOut: end,
        occupants: 2,
        pets: false,
        message: "Two people",
      }),
    ).rejects.toThrow("occupancy");
    await owner.mutation(api.listings.update, {
      id: ids.listing,
      maxOccupancy: null,
    });
    await approveFixtureEdit(t, ids.listing);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (
        await t.query(api.housingRequests.preview, {
          ...criteria,
          paginationOpts,
        })
      ).page.map((p) => p.listingId),
    ).toContain(ids.listing);
    await expect(
      owner.mutation(api.listings.update, { id: ids.listing, maxOccupancy: 0 }),
    ).rejects.toThrow();
  });

  it("records email delivery only after provider acceptance and uses an idempotency key", async () => {
    const { t, ids, tenant, owner, criteria } = await fixture();
    vi.stubEnv("RESEND_API_KEY", "re_fixture");
    vi.stubEnv("EMAIL_FROM", "requests@example.test");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test");
    const send = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "fixture-email" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", send);
    try {
      await tenant.mutation(api.housingRequests.create, {
        ...criteria,
        userId: ids.tenant,
      });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
      const deliveryId = (
        await owner.query(api.housingRequests.inbox, { paginationOpts })
      ).page[0].deliveryId;
      expect((await t.run((ctx) => ctx.db.get(deliveryId)))?.emailStatus).toBe(
        "sent",
      );
      expect(send).toHaveBeenCalledTimes(1);
      const body = JSON.parse(send.mock.calls[0][1].body);
      expect(body.to).toBe("owner@example.test");
      expect(body.text).toContain(
        "https://app.example.test/dashboard/landlord/requests",
      );
      expect(send.mock.calls[0][1].headers.get("Idempotency-Key")).toBe(
        `housing-request-${deliveryId}`,
      );
      await t.action(internal.housingRequestEmails.notifyOwner, { deliveryId });
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("records uncertain network outcomes without claiming delivery or retrying", async () => {
    const { t, ids, tenant, owner, criteria } = await fixture();
    vi.stubEnv("RESEND_API_KEY", "re_fixture");
    vi.stubEnv("EMAIL_FROM", "requests@example.test");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Provider unavailable")),
    );
    try {
      await tenant.mutation(api.housingRequests.create, {
        ...criteria,
        userId: ids.tenant,
      });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
      const deliveryId = (
        await owner.query(api.housingRequests.inbox, { paginationOpts })
      ).page[0].deliveryId;
      expect((await t.run((ctx) => ctx.db.get(deliveryId)))?.emailStatus).toBe(
        "unknown",
      );
      await t.action(internal.housingRequestEmails.notifyOwner, { deliveryId });
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("unmatched lead intake and proposals", () => {
  it("defaults new owners to matched-only, separate email opt-in and proof-bound recipients", async () => {
    const f = await fixture();
    const freshId = await f.t.run((ctx) =>
      ctx.db.insert("users", {
        authUserId: "fresh-owner",
        role: "landlord",
        name: "Synthetic new owner",
        email: "unconfirmed@example.test",
        createdAt: Date.now(),
      }),
    );
    const fresh = f.t.withIdentity({ subject: "fresh-owner" });
    expect(await fresh.query(api.housingRequests.leadPreferences, {})).toEqual({
      receiveUnmatched: false,
      emailEnabled: false,
      canEmail: false,
    });
    await expect(
      fresh.mutation(api.housingRequests.setLeadPreferences, {
        emailEnabled: true,
      }),
    ).rejects.toThrow(/Confirm/);
    await fresh.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
    });
    expect(
      (await fresh.query(api.housingRequests.leadPreferences, {})).emailEnabled,
    ).toBe(false);
    await expect(
      f.tenant.mutation(api.housingRequests.setLeadPreferences, {
        receiveUnmatched: true,
      }),
    ).rejects.toThrow(/Landlord/);
    await expect(
      f.t.query(api.housingRequests.leadPreferences, {}),
    ).rejects.toThrow(/sign in/);
  });
  it("backfills opted-in partial matches, explains differences and withholds phone until an exact delivery", async () => {
    const f = await fixture();
    const requestId = await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
      contactPreference: "phone",
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (await f.owner.query(api.housingRequests.inbox, { paginationOpts })).page,
    ).toEqual([]);
    expect(
      (await f.tenant.query(api.housingRequests.getMine, { paginationOpts }))
        .page[0].matchedProperties,
    ).toBe(0);
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const inbox = await f.owner.query(api.housingRequests.inbox, {
      paginationOpts,
    });
    expect(inbox.page).toHaveLength(1);
    expect(inbox.page[0]).toMatchObject({ kind: "unmatched", phone: null });
    const properties = await f.owner.query(
      api.housingRequests.matchingProperties,
      { requestId, paginationOpts },
    );
    expect(properties.page).toHaveLength(3);
    expect(
      properties.page.every(
        (p) =>
          p.kind === "unmatched" &&
          p.differences?.some((d) => d.field === "Monthly budget"),
      ),
    ).toBe(true);
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: false,
    });
    expect(
      (await f.owner.query(api.housingRequests.inbox, { paginationOpts })).page,
    ).toEqual([]);
    expect(
      (
        await f.owner.query(api.housingRequests.matchingProperties, {
          requestId,
          paginationOpts,
        })
      ).page,
    ).toEqual([]);
    await expect(
      f.owner.mutation(api.housingRequests.reply, {
        requestId,
        listingId: f.ids.listing,
        message: "Alternative proposal",
        acknowledgeDifferences: true,
        expectedDifferences: properties.page[0].differenceKey,
      }),
    ).rejects.toThrow(/no longer matches/);
  });
  it("excludes date conflicts, insufficient calendar coverage and unavailable starts rather than treating them as negotiable leads", async () => {
    const f = await fixture();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
    });
    await f.t.run(async (ctx) => {
      await ctx.db.insert("availabilityBlocks", {
        listingId: f.ids.listing,
        startDate: start + DAY,
        endDate: start + 2 * DAY,
        type: "unavailable",
        createdAt: Date.now(),
      });
      await ctx.db.patch(f.ids.second, { availableFrom: start + DAY });
      await ctx.db.patch(f.ids.expensive, { calendarSyncThrough: end - DAY });
    });
    await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (await f.owner.query(api.housingRequests.inbox, { paginationOpts })).page,
    ).toEqual([]);
    expect(
      await f.t.run((ctx) => ctx.db.query("housingRequestMatches").collect()),
    ).toHaveLength(0);
  });
  it("requires acknowledgement of the current differences and sends one explicitly unconfirmed private proposal", async () => {
    const f = await fixture();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
    });
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.listing, {
        price: 5000,
        bedrooms: 1,
        petFriendly: false,
        propertyType: "Apartment",
        utilitiesIncluded: false,
        parkingIncluded: false,
        amenities: [],
        maxOccupancy: 1,
      }),
    );
    const requestId = await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    let property = (
      await f.owner.query(api.housingRequests.matchingProperties, {
        requestId,
        paginationOpts,
      })
    ).page.find((p) => p.listingId === f.ids.listing)!;
    expect(property.differences?.map((d) => d.field).sort()).toEqual(
      [
        "Monthly budget",
        "Bedrooms",
        "Pets",
        "Property type",
        "Utilities",
        "Parking",
        "Occupants",
        "Amenities",
      ].sort(),
    );
    const args = {
      requestId,
      listingId: f.ids.listing,
      message: "I can discuss an alternative, subject to a new agreement.",
    };
    await expect(
      f.owner.mutation(api.housingRequests.reply, args),
    ).rejects.toThrow(/acknowledge/);
    await expect(
      f.owner.mutation(api.housingRequests.reply, {
        ...args,
        acknowledgeDifferences: true,
        expectedDifferences: "old",
      }),
    ).rejects.toThrow(/criteria changed/);
    const oldKey = property.differenceKey;
    await f.t.run((ctx) => ctx.db.patch(f.ids.listing, { price: 5100 }));
    await expect(
      f.owner.mutation(api.housingRequests.reply, {
        ...args,
        acknowledgeDifferences: true,
        expectedDifferences: oldKey,
      }),
    ).rejects.toThrow(/criteria changed/);
    property = (
      await f.owner.query(api.housingRequests.matchingProperties, {
        requestId,
        paginationOpts,
      })
    ).page.find((p) => p.listingId === f.ids.listing)!;
    const acknowledged = {
      ...args,
      acknowledgeDifferences: true,
      expectedDifferences: property.differenceKey,
    };
    await expect(
      f.owner.mutation(api.housingRequests.reply, {
        ...acknowledged,
        message: "x".repeat((property.maxReplyLength ?? 1700) + 1),
      }),
    ).rejects.toThrow(String(property.maxReplyLength));
    const conversations = await Promise.all([
      f.owner.mutation(api.housingRequests.reply, acknowledged),
      f.owner.mutation(api.housingRequests.reply, acknowledged),
    ]);
    expect(conversations[0]).toBe(conversations[1]);
    const messages = await f.t.run((ctx) => ctx.db.query("messages").collect());
    expect(messages).toHaveLength(1);
    expect(messages[0].content).toContain(
      "No booking or change of terms is confirmed.",
    );
    expect(messages[0].content).toContain(args.message);
    expect(
      await f.t.run((ctx) => ctx.db.query("bookingInquiries").collect()),
    ).toHaveLength(0);
    await expect(
      f.stranger.mutation(api.housingRequests.reply, acknowledged),
    ).rejects.toThrow(/authorized/);
  });
  it("upgrades an unmatched delivery once and preserves legacy exact-match history across later changes", async () => {
    const f = await fixture();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
    });
    const requestId = await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
      contactPreference: "phone",
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    await f.t.run((ctx) => ctx.db.patch(f.ids.listing, { price: 900 }));
    await f.t.mutation(internal.housingRequests.scanListing, {
      listingId: f.ids.listing,
      cursor: null,
    });
    expect(
      (await f.tenant.query(api.housingRequests.getMine, { paginationOpts }))
        .page[0].matchedProperties,
    ).toBe(1);
    expect(
      (await f.owner.query(api.housingRequests.inbox, { paginationOpts }))
        .page[0],
    ).toMatchObject({ kind: "matched", phone: null });
    expect(
      (
        await f.owner.query(api.housingRequests.leadContact, {
          requestId,
          listingId: f.ids.listing,
        })
      ).phone,
    ).toBe("+15555550123");
    const row = await f.t.run((ctx) =>
      ctx.db
        .query("housingRequestMatches")
        .withIndex("by_requestId_and_listingId", (q) =>
          q.eq("requestId", requestId).eq("listingId", f.ids.listing),
        )
        .unique(),
    );
    await f.t.run((ctx) =>
      ctx.db.patch(row!._id, { kind: undefined, matchedAt: undefined }),
    );
    for (const price of [5000, 900, 900]) {
      await f.t.run((ctx) => ctx.db.patch(f.ids.listing, { price }));
      await f.t.mutation(internal.housingRequests.scanListing, {
        listingId: f.ids.listing,
        cursor: null,
      });
    }
    expect(
      (await f.tenant.query(api.housingRequests.getMine, { paginationOpts }))
        .page[0].matchedProperties,
    ).toBe(1);
    expect(
      (
        await f.owner.query(api.listingPerformance.report, {
          listingId: f.ids.listing,
          days: 7,
        })
      ).rows.reduce((n, row) => n + row.matchedLeads, 0),
    ).toBe(1);
  });
  it("removes closed, fulfilled and expired requests and suppresses unmatched notifications after opt-out or proof expiry", async () => {
    const f = await fixture();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
    });
    const requestId = await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const delivery = (
      await f.owner.query(api.housingRequests.inbox, { paginationOpts })
    ).page[0];
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.owner, { email: "wrong@example.test" }),
    );
    const details = await f.t.query(
      internal.housingRequests.notificationDetails,
      { deliveryId: delivery.deliveryId },
    );
    expect(details?.email).toBe("owner@example.test");
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: false,
    });
    expect(
      await f.t.query(internal.housingRequests.notificationDetails, {
        deliveryId: delivery.deliveryId,
      }),
    ).toBeNull();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
    });
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.owner, { notificationEmailExpiresAt: Date.now() - 1 }),
    );
    expect(
      await f.t.query(internal.housingRequests.notificationDetails, {
        deliveryId: delivery.deliveryId,
      }),
    ).toBeNull();
    for (const status of ["closed", "fulfilled"] as const) {
      await f.t.run((ctx) => ctx.db.patch(requestId, { status }));
      expect(
        (await f.owner.query(api.housingRequests.inbox, { paginationOpts }))
          .page,
      ).toHaveLength(0);
    }
    await f.t.run((ctx) =>
      ctx.db.patch(requestId, {
        status: "open",
        moveInDate: Date.now() - 2 * DAY,
      }),
    );
    expect(
      (await f.owner.query(api.housingRequests.inbox, { paginationOpts })).page,
    ).toHaveLength(0);
  });
});
it("preserves existing travelers' exact-match sharing choice when an owner enables unmatched leads", async () => {
  const f = await fixture();
  await f.owner.mutation(api.housingRequests.setLeadPreferences, {
    receiveUnmatched: true,
  });
  const exactOnly = await f.tenant.mutation(api.housingRequests.create, {
    ...f.criteria,
    maxBudget: 1000,
    userId: f.ids.tenant,
  });
  await f.t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(
    (await f.owner.query(api.housingRequests.inbox, { paginationOpts })).page,
  ).toHaveLength(0);
  const alternatives = await f.tenant.mutation(api.housingRequests.create, {
    ...f.criteria,
    maxBudget: 1000,
    allowUnmatched: true,
    userId: f.ids.tenant,
  });
  await f.t.finishAllScheduledFunctions(vi.runAllTimers);
  const inbox = await f.owner.query(api.housingRequests.inbox, {
    paginationOpts,
  });
  expect(inbox.page.map((item) => item.request._id)).toEqual([alternatives]);
  expect(
    (
      await f.owner.query(api.housingRequests.matchingProperties, {
        requestId: exactOnly,
        paginationOpts,
      })
    ).page,
  ).toHaveLength(0);
});
it("pages all backfilled unmatched requests instead of stopping at the first scan or inbox page", async () => {
  const f = await fixture();
  const requestIds = await f.t.run(async (ctx) => {
    const ids = [];
    for (let i = 0; i < 55; i++)
      ids.push(
        await ctx.db.insert("housingRequests", {
          ...f.criteria,
          allowUnmatched: true,
          maxBudget: 1000,
          userId: f.ids.tenant,
          status: "open",
          createdAt: Date.now() + i,
        }),
      );
    return ids;
  });
  await f.owner.mutation(api.housingRequests.setLeadPreferences, {
    receiveUnmatched: true,
    emailEnabled: false,
  });
  await f.t.finishAllScheduledFunctions(vi.runAllTimers);
  const found = [];
  let cursor: string | null = null;
  for (let i = 0; i < 10; i++) {
    const page: FunctionReturnType<typeof api.housingRequests.inbox> =
      await f.owner.query(api.housingRequests.inbox, {
        paginationOpts: { cursor, numItems: 25 },
      });
    found.push(...page.page.map((item) => item.request._id));
    if (page.isDone) break;
    cursor = page.continueCursor;
  }
  expect(new Set(found).size).toBe(55);
  expect([...new Set(found)].sort()).toEqual(requestIds.sort());
  expect(
    (await f.owner.query(api.housingRequests.leadPreferences, {})).emailEnabled,
  ).toBe(false);
});

describe("dated unmatched lead metrics", () => {
  it("counts a first partial match once per rental space with independent legacy-row coverage", async () => {
    const f = await fixture(),
      began = Date.now(),
      day = Math.floor(began / DAY) * DAY;
    const counts = {
      impressions: 0,
      views: 4,
      shares: 0,
      saves: 0,
      unsaves: 0,
      bookingRequests: 0,
      threads: 0,
      matchedLeads: 0,
      phoneReveals: 3,
    };
    await f.t.run(async (ctx) => {
      await ctx.db.patch(f.ids.owner, { receiveUnmatchedLeads: true });
      await ctx.db.insert("listingPerformanceState", {
        listingId: f.ids.listing,
        ownerId: f.ids.owner,
        mode: "test",
        startedAt: began - 3 * DAY,
        phoneStartedAt: began - 2 * DAY,
      });
      await ctx.db.insert("ownerPerformanceState", {
        ownerId: f.ids.owner,
        mode: "test",
        startedAt: began - 3 * DAY,
        phoneStartedAt: began - 2 * DAY,
      });
      for (const d of [day - DAY, day]) {
        await ctx.db.insert("listingPerformanceDays", {
          listingId: f.ids.listing,
          ownerId: f.ids.owner,
          mode: "test",
          day: d,
          ...counts,
        });
        await ctx.db.insert("ownerPerformanceDays", {
          ownerId: f.ids.owner,
          mode: "test",
          day: d,
          ...counts,
        });
      }
    });
    expect(
      (
        await f.owner.query(api.listingPerformance.report, {
          listingId: f.ids.listing,
          days: 7,
        })
      ).unmatchedStartedAt,
    ).toBeNull();
    const requestId = await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
    });
    await Promise.all([
      f.t.mutation(internal.housingRequests.scanRequest, {
        requestId,
        cursor: null,
      }),
      f.t.mutation(internal.housingRequests.scanRequest, {
        requestId,
        cursor: null,
      }),
    ]);
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const report = await f.owner.query(api.listingPerformance.report, {
        listingId: f.ids.listing,
        days: 7,
      }),
      portfolio = await f.owner.query(api.listingPerformance.report, {
        days: 7,
      });
    expect(report.startedAt).toBe(began - 3 * DAY);
    expect(report.phoneStartedAt).toBe(began - 2 * DAY);
    expect(report.unmatchedStartedAt).toBeGreaterThanOrEqual(began);
    expect(report.unmatchedStartedAt).toBeLessThan(began + 1000);
    expect(report.rows[1]).toMatchObject({
      views: 4,
      phoneReveals: 3,
      unmatchedLeads: 1,
    });
    expect(portfolio.rows[1].unmatchedLeads).toBe(3);
    const rows = performanceSeries(
      report.rows,
      7,
      report.startedAt,
      Date.now(),
      report.phoneStartedAt,
      report.unmatchedStartedAt,
    );
    expect(rows[5]).toMatchObject({
      recorded: true,
      phoneRecorded: true,
      unmatchedRecorded: false,
    });
    expect(metricRecorded(rows[5], "unmatchedLeads")).toBe(false);
    expect(metricRecorded(rows[5], "phoneReveals")).toBe(true);
    const csv = performanceCsv(rows, "test")
      .split("\r\n")
      .map((line) => line.split(","));
    const metric = csv[0].indexOf("Unmatched housing requests"),
      coverage = csv[0].indexOf("Unmatched lead coverage");
    expect(csv[6][metric]).toBe("");
    expect(csv[6][coverage]).toBe("unavailable");
    expect(csv[7][metric]).toBe("1");
    expect(csv[7][coverage]).toBe("recorded");
    expect(JSON.stringify(report)).not.toContain("owner@example.test");
    expect(JSON.stringify(report)).not.toContain("+15555550123");
  });
  it("preserves unmatched history when a request later matches, then differs again on another day", async () => {
    const f = await fixture();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
      emailEnabled: false,
    });
    const requestId = await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const first = await f.owner.query(api.listingPerformance.report, {
      listingId: f.ids.listing,
      days: 7,
    });
    for (const price of [900, 5000, 5000]) {
      vi.setSystemTime(Date.now() + DAY);
      await f.t.run((ctx) => ctx.db.patch(f.ids.listing, { price }));
      await f.t.mutation(internal.housingRequests.scanListing, {
        listingId: f.ids.listing,
        cursor: null,
      });
    }
    const report = await f.owner.query(api.listingPerformance.report, {
      listingId: f.ids.listing,
      days: 7,
    });
    expect(report.rows.reduce((n, r) => n + r.unmatchedLeads, 0)).toBe(1);
    expect(report.rows.reduce((n, r) => n + r.matchedLeads, 0)).toBe(1);
    expect(report.unmatchedStartedAt).toBe(first.unmatchedStartedAt);
    await f.tenant.mutation(api.housingRequests.close, { id: requestId });
    expect(
      (
        await f.owner.query(api.listingPerformance.report, {
          listingId: f.ids.listing,
          days: 7,
        })
      ).rows.reduce((n, r) => n + r.unmatchedLeads, 0),
    ).toBe(1);
  });
  it("does not count absent sharing permission, blocks, conflicts, or a public caller's claimed metric", async () => {
    const f = await fixture();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      receiveUnmatched: true,
      emailEnabled: false,
    });
    await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(
      (
        await f.owner.query(api.listingPerformance.report, {
          listingId: f.ids.listing,
          days: 7,
        })
      ).unmatchedStartedAt,
    ).toBeNull();
    await f.t.run((ctx) =>
      ctx.db.insert("userBlocks", {
        blockerId: f.ids.owner,
        blockedId: f.ids.tenant,
        createdAt: Date.now(),
      }),
    );
    await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    await f.t.run(async (ctx) => {
      const blocks = await ctx.db.query("userBlocks").collect();
      for (const block of blocks) await ctx.db.delete(block._id);
      await ctx.db.insert("availabilityBlocks", {
        listingId: f.ids.listing,
        startDate: start + DAY,
        endDate: start + 2 * DAY,
        type: "unavailable",
        createdAt: Date.now(),
      });
    });
    await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      maxBudget: 1000,
      allowUnmatched: true,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const result = await f.owner.query(api.listingPerformance.report, {
      listingId: f.ids.listing,
      days: 7,
    });
    expect(result.unmatchedStartedAt).toBeNull();
    expect(result.rows).toHaveLength(0);
    await expect(
      f.t.mutation(api.listingPerformance.observe, {
        listingIds: [f.ids.listing],
        kind: "unmatchedLeads" as "views",
        clientId: "00000000-0000-4000-8000-000000000001",
      }),
    ).rejects.toThrow();
    await expect(
      f.stranger.query(api.listingPerformance.report, {
        listingId: f.ids.listing,
        days: 7,
      }),
    ).rejects.toThrow(/authorized/);
    vi.stubEnv("CREEM_API_KEY", "creem_synthetic_mode_only");
    const prod = await f.owner.query(api.listingPerformance.report, {
      listingId: f.ids.listing,
      days: 7,
    });
    expect(prod.mode).toBe("prod");
    expect(prod.rows).toHaveLength(0);
    expect(prod.unmatchedStartedAt).toBeNull();
  });
  it("does not reconstruct pre-existing unmatched candidates into new daily activity", async () => {
    const f = await fixture();
    const requestId = await f.t.run(async (ctx) => {
      await ctx.db.patch(f.ids.owner, { receiveUnmatchedLeads: true });
      const requestId = await ctx.db.insert("housingRequests", {
        ...f.criteria,
        maxBudget: 1000,
        allowUnmatched: true,
        userId: f.ids.tenant,
        status: "open",
        createdAt: Date.now() - DAY,
      });
      await ctx.db.insert("housingRequestMatches", {
        requestId,
        listingId: f.ids.listing,
        landlordId: f.ids.owner,
        kind: "unmatched",
        createdAt: Date.now() - DAY,
        unmatchedAt: Date.now() - DAY,
      });
      return requestId;
    });
    await f.t.mutation(internal.housingRequests.scanRequest, {
      requestId,
      cursor: null,
    });
    const report = await f.owner.query(api.listingPerformance.report, {
      listingId: f.ids.listing,
      days: 7,
    });
    expect(report.rows).toHaveLength(0);
    expect(report.unmatchedStartedAt).toBeNull();
  });
});

describe("per-space lead email preferences and send fencing", () => {
  async function delivered() {
    const f = await fixture();
    const requestId = await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const delivery = await f.t.run((ctx) =>
      ctx.db
        .query("housingRequestDeliveries")
        .withIndex("by_requestId_and_landlordId", (q) =>
          q.eq("requestId", requestId).eq("landlordId", f.ids.owner),
        )
        .unique(),
    );
    return { ...f, requestId, delivery: delivery! };
  }
  it("inherits and resets owner-bound settings without changing publication or revision", async () => {
    const f = await fixture();
    const before = await f.t.run((ctx) => ctx.db.get(f.ids.listing));
    expect(
      await f.owner.query(api.leadNotifications.preferences, {
        listingId: f.ids.listing,
      }),
    ).toMatchObject({ override: null, enabled: true });
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: f.ids.listing,
      emailEnabled: false,
    });
    expect(
      await f.owner.query(api.leadNotifications.preferences, {
        listingId: f.ids.listing,
      }),
    ).toMatchObject({ override: false, enabled: false });
    expect(await f.t.run((ctx) => ctx.db.get(f.ids.listing))).toEqual(before);
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: f.ids.listing,
      emailEnabled: null,
    });
    expect(
      await f.owner.query(api.leadNotifications.preferences, {
        listingId: f.ids.listing,
      }),
    ).toMatchObject({ override: null, enabled: true });
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: f.ids.listing,
      emailEnabled: false,
    });
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.listing, { landlordId: f.ids.stranger }),
    );
    expect(
      await f.stranger.query(api.leadNotifications.preferences, {
        listingId: f.ids.listing,
      }),
    ).toMatchObject({ override: null, enabled: true });
    await expect(
      f.owner.query(api.leadNotifications.preferences, {
        listingId: f.ids.listing,
      }),
    ).rejects.toThrow("Not authorized");
  });
  it("denies anonymous/foreign owners and requires current proof to turn a space on", async () => {
    const f = await fixture();
    await expect(
      f.t.query(api.leadNotifications.preferences, {
        listingId: f.ids.listing,
      }),
    ).rejects.toThrow("sign in");
    await expect(
      f.stranger.mutation(api.leadNotifications.setPreference, {
        listingId: f.ids.listing,
        emailEnabled: false,
      }),
    ).rejects.toThrow("Not authorized");
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.owner, { notificationEmailExpiresAt: Date.now() - 1 }),
    );
    await expect(
      f.owner.mutation(api.leadNotifications.setPreference, {
        listingId: f.ids.listing,
        emailEnabled: true,
      }),
    ).rejects.toThrow("Confirm");
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: f.ids.listing,
      emailEnabled: false,
    });
    expect(
      (
        await f.owner.query(api.leadNotifications.preferences, {
          listingId: f.ids.listing,
        })
      ).enabled,
    ).toBe(false);
  });
  it("keeps a muted space's lead in the inbox and allows a second space to override default-off", async () => {
    const f = await fixture();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      emailEnabled: false,
    });
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: f.ids.second,
      emailEnabled: true,
    });
    await f.tenant.mutation(api.housingRequests.create, {
      ...f.criteria,
      userId: f.ids.tenant,
    });
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const inbox = await f.owner.query(api.housingRequests.inbox, {
      paginationOpts,
    });
    expect(inbox.page).toHaveLength(1);
    const properties = await f.owner.query(
      api.housingRequests.matchingProperties,
      { requestId: inbox.page[0].request._id, paginationOpts },
    );
    expect(properties.page).toHaveLength(2);
    const delivery = await f.t.run((ctx) =>
      ctx.db.get(inbox.page[0].deliveryId),
    );
    expect(delivery).toMatchObject({
      notificationListingId: f.ids.second,
      emailStatus: "unconfigured",
    });
    // Editing a preference alone never sends old leads.
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: f.ids.second,
      emailEnabled: false,
    });
    expect(await f.t.run((ctx) => ctx.db.get(delivery!._id))).toEqual(delivery);
  });
  it("reselects after a queued space is muted and rejects obsolete jobs and status updates", async () => {
    const f = await delivered();
    const oldGeneration = f.delivery.emailGeneration!;
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: f.delivery.notificationListingId!,
      emailEnabled: false,
    });
    expect(
      await f.t.mutation(internal.leadNotifications.prepareSend, {
        deliveryId: f.delivery._id,
        generation: oldGeneration,
        configured: true,
      }),
    ).toBeNull();
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    const updated = (await f.t.run((ctx) => ctx.db.get(f.delivery._id)))!;
    expect(updated.emailGeneration).toBeGreaterThan(oldGeneration);
    expect(updated.notificationListingId).not.toBe(
      f.delivery.notificationListingId,
    );
    expect(
      await f.t.mutation(internal.leadNotifications.prepareSend, {
        deliveryId: f.delivery._id,
        generation: oldGeneration,
        configured: true,
      }),
    ).toBeNull();
    await f.t.mutation(internal.leadNotifications.finish, {
      deliveryId: f.delivery._id,
      generation: oldGeneration,
      status: "sent",
    });
    await f.t.mutation(internal.housingRequests.recordEmailStatus, {
      deliveryId: f.delivery._id,
      status: "sent",
    });
    expect(
      (await f.t.run((ctx) => ctx.db.get(f.delivery._id)))?.emailStatus,
    ).toBe("unconfigured");
  });
  it("allows only one provider attempt even for concurrent actions and leaves stale attempts unknown", async () => {
    const f = await delivered();
    const prepared = await Promise.all(
      [1, 2].map(() =>
        f.t.mutation(internal.leadNotifications.prepareSend, {
          deliveryId: f.delivery._id,
          generation: f.delivery.emailGeneration,
          configured: true,
        }),
      ),
    );
    expect(prepared.filter(Boolean)).toHaveLength(1);
    await f.t.run((ctx) =>
      ctx.db.patch(f.delivery._id, {
        emailStatus: "queued",
        emailSelectionStartedAt: Date.now() - 16 * 60_000,
      }),
    );
    await f.t.mutation(internal.leadNotifications.recover, {});
    expect(
      (await f.t.run((ctx) => ctx.db.get(f.delivery._id)))?.emailStatus,
    ).toBe("unknown");
    expect(
      await f.t.mutation(internal.leadNotifications.prepareSend, {
        deliveryId: f.delivery._id,
        configured: true,
      }),
    ).toBeNull();
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
  });
  it("pages beyond 25 candidates to find an enabled space and recovers pre-upgrade queued work", async () => {
    const f = await delivered();
    await f.owner.mutation(api.housingRequests.setLeadPreferences, {
      emailEnabled: false,
    });
    const last = await f.t.run(async (ctx) => {
      await ctx.db.delete(f.delivery._id);
      for (const row of await ctx.db.query("housingRequestMatches").collect())
        await ctx.db.delete(row._id);
      let last = f.ids.listing;
      for (let i = 0; i < 28; i++) {
        last = await ctx.db.insert("listings", {
          ...f.ids.data,
          title: `Paged home ${i}`,
        });
        await ctx.db.insert("housingRequestMatches", {
          listingId: last,
          requestId: f.requestId,
          landlordId: f.ids.owner,
          createdAt: Date.now(),
          kind: "matched",
        });
      }
      return last;
    });
    await seedPublishedFixtures(f.t);
    await f.owner.mutation(api.leadNotifications.setPreference, {
      listingId: last,
      emailEnabled: true,
    });
    const deliveryId = await f.t.run((ctx) =>
      ctx.db.insert("housingRequestDeliveries", {
        requestId: f.requestId,
        landlordId: f.ids.owner,
        createdAt: Date.now(),
        emailStatus: "queued",
      }),
    );
    await f.t.mutation(internal.leadNotifications.recover, {});
    await f.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await f.t.run((ctx) => ctx.db.get(deliveryId))).toMatchObject({
      notificationListingId: last,
      emailStatus: "unconfigured",
      emailGeneration: 1,
    });
  });
  it("rechecks request status and current email proof before the provider attempt", async () => {
    const f = await delivered();
    await f.tenant.mutation(api.housingRequests.close, { id: f.requestId });
    expect(
      await f.t.mutation(internal.leadNotifications.prepareSend, {
        deliveryId: f.delivery._id,
        configured: true,
      }),
    ).toBeNull();
    expect(
      (await f.t.run((ctx) => ctx.db.get(f.delivery._id)))?.emailStatus,
    ).toBe("suppressed");
    const g = await delivered();
    await g.t.run((ctx) =>
      ctx.db.patch(g.ids.owner, { notificationEmailExpiresAt: Date.now() - 1 }),
    );
    expect(
      await g.t.mutation(internal.leadNotifications.prepareSend, {
        deliveryId: g.delivery._id,
        configured: true,
      }),
    ).toBeNull();
    expect(
      (await g.t.run((ctx) => ctx.db.get(g.delivery._id)))?.emailAttemptedAt,
    ).toBeUndefined();
  });
  it("distinguishes explicit provider rejection from uncertain network outcomes", async () => {
    const f = await delivered();
    vi.stubEnv("RESEND_API_KEY", "re_fixture");
    vi.stubEnv("EMAIL_FROM", "requests@example.test");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test");
    const send = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ name: "validation_error", message: "Rejected" }),
          { status: 422 },
        ),
      );
    vi.stubGlobal("fetch", send);
    try {
      await f.t.action(internal.housingRequestEmails.notifyOwner, {
        deliveryId: f.delivery._id,
        generation: f.delivery.emailGeneration,
      });
      expect(
        (await f.t.run((ctx) => ctx.db.get(f.delivery._id)))?.emailStatus,
      ).toBe("failed");
      await f.t.action(internal.housingRequestEmails.notifyOwner, {
        deliveryId: f.delivery._id,
        generation: f.delivery.emailGeneration,
      });
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
