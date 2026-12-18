import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FunctionReturnType } from "convex/server";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { seedPublishedFixtures } from "./helpers/publication";
import { intentFilters, parseIntent } from "../lib/intent";
import { normalizeSearch } from "../lib/search";

const modules = import.meta.glob("../convex/**/*.ts");
const clock = Date.UTC(2027, 0, 4);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(clock);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const base = {
  description: "Furnished monthly home.",
  address: "PRIVATE STREET 1",
  zip: "86001",
  price: 2000,
  bedrooms: 2,
  bathrooms: 1,
  maxOccupancy: 4,
  amenities: ["WiFi"],
  photos: [],
  petFriendly: false,
  utilitiesIncluded: false,
  parkingIncluded: false,
  availableFrom: 0,
  minStay: 1,
  status: "active" as const,
  createdAt: 0,
  views: 0,
};

async function world() {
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
    const owner = await user("owner", "landlord"),
      other = await user("other", "landlord"),
      staff = await user("staff", "admin"),
      tenant = await user("tenant", "tenant");
    const listing = (fields: Record<string, unknown>) =>
      ctx.db.insert("listings", {
        ...base,
        landlordId: owner,
        title: "Home",
        city: "Flagstaff",
        state: "AZ",
        searchCity: "flagstaff",
        searchState: "AZ",
        propertyType: "House",
        ...fields,
      } as never);
    return {
      owner,
      other,
      staff,
      tenant,
      // Tagged by its owner.
      cabin: await listing({
        title: "Pine ridge cabin",
        propertyType: "Cabin",
        tags: ["rustic", "winter"],
        createdAt: 3,
      }),
      // Untagged, but its own description says rustic and snow.
      described: await listing({
        title: "Old timber cabin",
        description: "Rustic rooms, snow from November.",
        propertyType: "Cabin",
        createdAt: 2,
      }),
      // Rustic, but not a winter home.
      summer: await listing({
        title: "Desert cabin",
        propertyType: "Cabin",
        tags: ["rustic", "summer"],
        createdAt: 1,
      }),
      // Right tags, wrong state.
      utah: await listing({
        title: "Wasatch cabin",
        city: "Park City",
        state: "UT",
        searchCity: "park city",
        searchState: "UT",
        propertyType: "Cabin",
        tags: ["rustic", "winter"],
        createdAt: 4,
      }),
      condo: await listing({
        title: "Downtown condo",
        propertyType: "Condo",
        tags: ["winter", "rustic"],
        createdAt: 5,
      }),
    };
  });
  await seedPublishedFixtures(t);
  return {
    t,
    ids,
    owner: t.withIdentity({ subject: "owner" }),
    other: t.withIdentity({ subject: "other" }),
    staff: t.withIdentity({ subject: "staff" }),
    tenant: t.withIdentity({ subject: "tenant" }),
  };
}

type Page = FunctionReturnType<typeof api.search.listings>;
async function search(t: ReturnType<typeof convexTest>, query: string) {
  const filters = normalizeSearch(intentFilters(parseIntent(query)));
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const page: Page = await t.query(api.search.listings, {
      ...filters,
      paginationOpts: { numItems: 24, cursor },
    });
    ids.push(...page.page.map((l) => l._id));
    if (page.isDone) return ids;
    cursor = page.continueCursor;
  }
  throw new Error("Search did not finish.");
}

async function backfill(t: ReturnType<typeof convexTest>) {
  await t.mutation(internal.listings.backfillSearchText, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

describe("intent search over listings", () => {
  it("answers 'rustic winter cabin in Arizona' with AI disabled, before and after the backfill", async () => {
    vi.stubEnv("AI_SEARCH_ENABLED", "");
    const { t, ids } = await world();
    const expected = [ids.cabin, ids.described].sort();
    // Before the backfill the ordinary index answers and matchSearch applies tags.
    expect((await search(t, "rustic winter cabin in Arizona")).sort()).toEqual(
      expected,
    );
    await backfill(t);
    expect((await search(t, "rustic winter cabin in Arizona")).sort()).toEqual(
      expected,
    );
    expect((await search(t, "rustic cabin in Arizona")).sort()).toEqual(
      [ids.cabin, ids.described, ids.summer].sort(),
    );
    expect(await search(t, "Pine ridge")).toEqual([ids.cabin]);
  });

  it("reads the search_text index once the backfill is complete", async () => {
    const { t, ids } = await world();
    await backfill(t);
    const migration = await t.run((ctx) =>
      ctx.db
        .query("dataMigrations")
        .withIndex("by_name", (q) => q.eq("name", "searchTextV1"))
        .unique(),
    );
    expect(migration?.complete).toBe(true);
    // Hide one listing from the full-text index only. The index path cannot
    // see it; the ordinary path (an explicit price sort) still can.
    await t.run((ctx) => ctx.db.patch(ids.cabin, { searchText: "" }));
    expect(await search(t, "pine ridge")).toEqual([]);
    expect(await search(t, "cheapest pine ridge")).toEqual([ids.cabin]);
  });

  it("backfills in bounded pages and marks the migration complete", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const owner = await ctx.db.insert("users", {
        authUserId: "owner",
        role: "landlord",
        name: "owner",
        email: "owner@example.test",
        createdAt: 0,
      });
      for (let i = 0; i < 230; i++)
        await ctx.db.insert("listings", {
          ...base,
          landlordId: owner,
          title: `Home ${i}`,
          city: "Austin",
          state: "TX",
          propertyType: "House",
        });
    });
    await t.mutation(internal.listings.backfillSearchText, {});
    const afterOne = await t.run(async (ctx) =>
      (await ctx.db.query("listings").collect()).filter((l) => l.searchText),
    );
    expect(afterOne).toHaveLength(100);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const rows = await t.run((ctx) => ctx.db.query("listings").collect());
    expect(rows.every((l) => l.searchText?.includes(l.title))).toBe(true);
    expect(rows.every((l) => !l.searchText?.includes("PRIVATE"))).toBe(true);
    // A second run after completion does nothing.
    await t.mutation(internal.listings.backfillSearchText, {});
  });
});

describe("listings.setTags", () => {
  it("saves known tags for the owner without sending the listing back to review", async () => {
    const { t, ids, owner, other, tenant } = await world();
    const before = (await t.run((ctx) => ctx.db.get(ids.summer)))!;
    await expect(
      t.mutation(api.listings.setTags, { id: ids.summer, tags: ["quiet"] }),
    ).rejects.toThrow("Not authenticated");
    await expect(
      other.mutation(api.listings.setTags, { id: ids.summer, tags: ["quiet"] }),
    ).rejects.toThrow("Not authorized");
    await expect(
      tenant.mutation(api.listings.setTags, { id: ids.summer, tags: ["quiet"] }),
    ).rejects.toThrow("Not authorized");
    await expect(
      owner.mutation(api.listings.setTags, { id: ids.summer, tags: ["haunted"] }),
    ).rejects.toThrow("Choose tags from the list.");
    await expect(
      owner.mutation(api.listings.setTags, {
        id: ids.summer,
        tags: [
          "rustic", "modern", "luxury", "cozy", "minimalist", "historic",
          "industrial", "farmhouse", "boho", "midcentury", "mountain", "beach",
          "lakefront", "desert", "forest", "downtown", "suburban",
        ],
      }),
    ).rejects.toThrow("at most 16");
    expect(
      await owner.mutation(api.listings.setTags, {
        id: ids.summer,
        tags: ["Quiet", "desert", "quiet"],
      }),
    ).toEqual(["desert", "quiet"]);
    const after = (await t.run((ctx) => ctx.db.get(ids.summer)))!;
    expect(after.tags).toEqual(["desert", "quiet"]);
    expect(after.searchText).toContain("Desert");
    expect(after.searchText).toContain("tranquil");
    expect(after.status).toBe(before.status);
    expect(after.revision).toBe(before.revision);
    expect(after.approvalStatus).toBe(before.approvalStatus);
  });
});

describe("listing text maintenance", () => {
  const draft = (landlordId: Id<"users">) => ({
    landlordId,
    title: "Lakeside cottage",
    description: "Quiet water views.",
    address: "PRIVATE ROAD 9",
    city: "Austin",
    state: "TX",
    zip: "78701",
    price: 1500,
    bedrooms: 1,
    bathrooms: 1,
    propertyType: "Cottage",
    amenities: ["Balcony"],
    photos: [],
    petFriendly: true,
    utilitiesIncluded: false,
    parkingIncluded: false,
    availableFrom: clock,
  });

  it("create and update keep searchText current and never index the address", async () => {
    const { t, ids, owner } = await world();
    const id = await owner.mutation(api.listings.create, draft(ids.owner));
    let row = (await t.run((ctx) => ctx.db.get(id)))!;
    expect(row.searchText).toContain("Lakeside cottage");
    expect(row.searchText).toContain("casita");
    expect(row.searchText).toContain("Outdoor space");
    expect(row.searchText).not.toContain("PRIVATE");
    await owner.mutation(api.listings.update, { id, title: "Hilltop cottage" });
    row = (await t.run((ctx) => ctx.db.get(id)))!;
    expect(row.searchText).toContain("Hilltop cottage");
    expect(row.searchText).not.toContain("Lakeside");
  });

  it("filling in searchText alone does not create a new revision", async () => {
    const { t, ids, owner } = await world();
    const before = (await t.run((ctx) => ctx.db.get(ids.cabin)))!;
    expect(before.searchText).toBeUndefined();
    await owner.mutation(api.listings.update, { id: ids.cabin, title: before.title });
    const after = (await t.run((ctx) => ctx.db.get(ids.cabin)))!;
    expect(after.searchText).toContain("Pine ridge cabin");
    expect(after.revision).toBe(before.revision);
    expect(after.status).toBe("active");
  });

  it("caps the length of owner text (04 L3)", async () => {
    const { ids, owner } = await world();
    await expect(
      owner.mutation(api.listings.create, {
        ...draft(ids.owner),
        title: "x".repeat(151),
      }),
    ).rejects.toThrow("Title must be at most 150 characters.");
    await expect(
      owner.mutation(api.listings.create, {
        ...draft(ids.owner),
        address: "x".repeat(201),
      }),
    ).rejects.toThrow("Address must be at most 200 characters.");
    await expect(
      owner.mutation(api.listings.update, {
        id: ids.cabin,
        description: "x".repeat(10001),
      }),
    ).rejects.toThrow("Description must be at most 10,000 characters.");
  });
});

describe("listing deletion and review", () => {
  it("deletes every saved row through the index, in batches", async () => {
    const { t, ids, owner } = await world();
    await t.run(async (ctx) => {
      for (let i = 0; i < 620; i++)
        await ctx.db.insert("savedListings", {
          tenantId: ids.tenant,
          listingId: ids.summer,
          savedAt: i,
        });
      await ctx.db.insert("savedListings", {
        tenantId: ids.tenant,
        listingId: ids.cabin,
        savedAt: 1,
      });
    });
    await owner.mutation(api.listings.deleteListing, { id: ids.summer });
    const count = (listingId: Id<"listings">) =>
      t.run(async (ctx) =>
        (
          await ctx.db
            .query("savedListings")
            .withIndex("by_listing", (q) => q.eq("listingId", listingId))
            .collect()
        ).length,
      );
    expect(await count(ids.summer)).toBe(120);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await count(ids.summer)).toBe(0);
    expect(await count(ids.cabin)).toBe(1);
  });

  it("records approval and rejection in the audit log and notifies the owner", async () => {
    const { t, ids, staff } = await world();
    const listing = (await t.run((ctx) => ctx.db.get(ids.cabin)))!;
    await staff.mutation(api.listings.approveListing, {
      id: ids.cabin,
      expectedRevision: listing.revision ?? 0,
      note: "Photos match the description",
    });
    await staff.mutation(api.listings.rejectListing, {
      id: ids.summer,
      expectedRevision:
        (await t.run((ctx) => ctx.db.get(ids.summer)))!.revision ?? 0,
      note: "Internal staff note",
    });
    const { log, notes } = await t.run(async (ctx) => ({
      log: await ctx.db.query("auditLog").collect(),
      notes: await ctx.db.query("notifications").collect(),
    }));
    expect(log.map((row) => [row.action, row.targetId, row.actorId])).toEqual([
      ["listing.approve", ids.cabin, ids.staff],
      ["listing.reject", ids.summer, ids.staff],
    ]);
    expect(log[0].detail).toContain("Photos match the description");
    expect(
      notes.map((n) => [n.userId, n.kind, n.title, n.href]),
    ).toEqual([
      [ids.owner, "listing_approved", "Listing approved", "/dashboard/landlord/listings"],
      [
        ids.owner,
        "listing_rejected",
        "Listing needs changes",
        `/dashboard/landlord/listings/${ids.summer}/edit`,
      ],
    ]);
    expect(notes[1].body).not.toContain("Internal staff note");
    const scheduled = await t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    const approvedEmail = scheduled.find((job) =>
      job.name.includes("sendListingApprovedEmail"),
    );
    expect(approvedEmail?.args[0]).toMatchObject({
      ownerId: ids.owner,
      listingId: String(ids.cabin),
    });
  });

  it("records a deletion in the audit log and purges the listing's videos", async () => {
    const { t, ids, owner } = await world();
    await t.run((ctx) =>
      ctx.db.insert("listingVideos", {
        listingId: ids.cabin,
        ownerId: ids.owner,
        muxUploadId: "upload-qa",
        status: "errored",
        createdAt: 1,
        updatedAt: 1,
      }),
    );
    await owner.mutation(api.listings.deleteListing, { id: ids.cabin });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const { log, videos } = await t.run(async (ctx) => ({
      log: await ctx.db.query("auditLog").collect(),
      videos: await ctx.db.query("listingVideos").collect(),
    }));
    expect(log.map((row) => [row.action, row.targetId, row.actorId])).toEqual([
      ["listing.delete", ids.cabin, ids.owner],
    ]);
    expect(videos).toEqual([]);
  });
});

describe("search cursors across the searchTextV1 switch", () => {
  const filtersFor = (query: string) =>
    normalizeSearch(intentFilters(parseIntent(query)));

  it("a cursor issued before the backfill finished restarts on the index path instead of failing", async () => {
    vi.stubEnv("AI_SEARCH_ENABLED", "");
    const { t, ids } = await world();
    const filters = filtersFor("rustic winter cabin in Arizona");
    const first: Page = await t.query(api.search.listings, {
      ...filters,
      paginationOpts: { numItems: 1, cursor: null },
    });
    expect(first.isDone).toBe(false);
    expect(first.continueCursor.startsWith("txt:")).toBe(false);
    // The migration completes between two page loads.
    await backfill(t);
    const next: Page = await t.query(api.search.listings, {
      ...filters,
      paginationOpts: { numItems: 24, cursor: first.continueCursor },
    });
    // Started over on the full-text index: every match, from the first.
    expect(next.page.map((l) => l._id).sort()).toEqual(
      [ids.cabin, ids.described].sort(),
    );
    if (!next.isDone) expect(next.continueCursor.startsWith("txt:")).toBe(true);
  });

  it("index-path cursors are tagged and page on; a tagged cursor on the ordinary path restarts", async () => {
    vi.stubEnv("AI_SEARCH_ENABLED", "");
    const { t, ids } = await world();
    await backfill(t);
    const filters = filtersFor("rustic winter cabin in Arizona");
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 10; i++) {
      const page: Page = await t.query(api.search.listings, {
        ...filters,
        paginationOpts: { numItems: 1, cursor },
      });
      seen.push(...page.page.map((l) => l._id));
      if (page.isDone) break;
      expect(page.continueCursor.startsWith("txt:")).toBe(true);
      cursor = page.continueCursor;
    }
    expect(seen.sort()).toEqual([ids.cabin, ids.described].sort());
    // The same tagged cursor given to a query on the ordinary index (here a
    // price sort) is not a valid cursor there: it starts from the first page.
    const priced: Page = await t.query(api.search.listings, {
      ...filtersFor("cheapest rustic winter cabin in Arizona"),
      paginationOpts: { numItems: 24, cursor: "txt:stale" },
    });
    expect(priced.page.map((l) => l._id).sort()).toEqual(
      [ids.cabin, ids.described].sort(),
    );
  });
});
