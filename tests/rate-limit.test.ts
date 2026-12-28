import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { TURNSTILE_REQUIRED } from "../convex/lib/turnstile";
import { isUserError } from "../convex/lib/errors";
import {
  MAX_RATE_LIMIT_WINDOW_MS,
  RATE_LIMITED,
  rateLimit,
} from "../convex/lib/rateLimit";

const modules = import.meta.glob("../convex/**/*.ts");
const HOUR = 3_600_000;
const start = Date.UTC(2027, 0, 1, 10, 0, 0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
});
afterEach(() => vi.useRealTimers());

async function attempt(promise: Promise<unknown>) {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error;
  }
}

describe("rateLimit", () => {
  it("allows max events per window, then refuses with a user error", async () => {
    const t = convexTest(schema, modules);
    const hit = () =>
      t.run((ctx) => rateLimit(ctx, "msg:u1", { max: 3, windowMs: HOUR }));
    for (let i = 0; i < 3; i++) expect(await attempt(hit())).toBe("ok");
    const refused = await attempt(hit());
    expect(isUserError(refused)).toBe(true);
    expect((refused as Error).message).toBe(RATE_LIMITED);
    // A refused call does not count further.
    const row = await t.run((ctx) =>
      ctx.db
        .query("rateLimits")
        .withIndex("by_key", (q) => q.eq("key", "msg:u1"))
        .unique(),
    );
    expect(row?.count).toBe(3);
  });

  it("starts a fresh count in the next window", async () => {
    const t = convexTest(schema, modules);
    const hit = () =>
      t.run((ctx) => rateLimit(ctx, "msg:u1", { max: 1, windowMs: HOUR }));
    expect(await attempt(hit())).toBe("ok");
    expect(isUserError(await attempt(hit()))).toBe(true);
    vi.setSystemTime(start + HOUR);
    expect(await attempt(hit())).toBe("ok");
    const rows = await t.run((ctx) => ctx.db.query("rateLimits").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ windowStart: start + HOUR, count: 1 });
  });

  it("keeps keys independent and uses a custom message", async () => {
    const t = convexTest(schema, modules);
    const options = { max: 1, windowMs: HOUR, message: "Daily inquiry limit reached." };
    expect(
      await attempt(t.run((ctx) => rateLimit(ctx, "inquiry:a", options))),
    ).toBe("ok");
    expect(
      await attempt(t.run((ctx) => rateLimit(ctx, "inquiry:b", options))),
    ).toBe("ok");
    const refused = await attempt(
      t.run((ctx) => rateLimit(ctx, "inquiry:a", options)),
    );
    expect((refused as Error).message).toBe("Daily inquiry limit reached.");
  });

  it("rejects bad arguments as an internal error", async () => {
    const t = convexTest(schema, modules);
    for (const options of [
      { max: 0, windowMs: HOUR },
      { max: 1.5, windowMs: HOUR },
      { max: 1, windowMs: 10 },
      { max: 1, windowMs: MAX_RATE_LIMIT_WINDOW_MS + 1 },
    ]) {
      const error = await attempt(
        t.run((ctx) => rateLimit(ctx, "k", options)),
      );
      expect(error).toBeInstanceOf(Error);
      expect(isUserError(error)).toBe(false);
    }
    const empty = await attempt(
      t.run((ctx) => rateLimit(ctx, "", { max: 1, windowMs: HOUR })),
    );
    expect(isUserError(empty)).toBe(false);
  });
});

describe("maintenance.pruneRateLimits", () => {
  it("deletes only windows older than two days", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("rateLimits", {
        key: "old",
        windowStart: start - 3 * MAX_RATE_LIMIT_WINDOW_MS,
        count: 4,
      });
      await ctx.db.insert("rateLimits", {
        key: "recent",
        windowStart: start - MAX_RATE_LIMIT_WINDOW_MS,
        count: 2,
      });
    });
    expect(await t.mutation(internal.maintenance.pruneRateLimits, {})).toBe(1);
    const keys = await t.run(async (ctx) =>
      (await ctx.db.query("rateLimits").collect()).map((r) => r.key),
    );
    expect(keys).toEqual(["recent"]);
  });
});

// ---------------------------------------------------------------------------
// Area E abuse limits (04 H3, M1, M3, M4, L2, L11). Each one rejects at its
// threshold and leaves the limited work undone.
// ---------------------------------------------------------------------------

async function people() {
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
    return {
      tenant: await user("tenant", "tenant"),
      agency: await user("agency", "tenant"),
      owner: await user("owner", "landlord"),
    };
  });
  return {
    t,
    ids,
    tenant: t.withIdentity({ subject: "tenant" }),
    agency: t.withIdentity({ subject: "agency" }),
    owner: t.withIdentity({ subject: "owner" }),
  };
}
const DAY = 24 * HOUR;
/** Stay dates are whole UTC days. */
const midnight = start - (start % DAY);
const windowStart = (ms: number) => start - (start % ms);

describe("contact form (04 M1)", () => {
  const contact = {
    name: "Visitor",
    email: "visitor@example.test",
    subject: "General Inquiry",
    message: "I have a question about monthly stays.",
  };
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("caps anonymous submissions across all addresses", async () => {
    const { t, tenant } = await people();
    await t.mutation(api.support.submitContact, contact);
    await t.run((ctx) =>
      ctx.db
        .query("rateLimits")
        .withIndex("by_key", (q) => q.eq("key", "contact:anon"))
        .unique()
        .then((row) => ctx.db.patch(row!._id, { count: 100 })),
    );
    const refused = await attempt(
      t.mutation(api.support.submitContact, { ...contact, email: "fresh@example.test" }),
    );
    expect(isUserError(refused)).toBe(true);
    expect((refused as Error).message).toContain("a lot of messages");
    // Signed-in people have their own per-account limit instead.
    expect(await attempt(tenant.mutation(api.support.submitContact, contact))).toBe("ok");
    const cases = await t.run((ctx) => ctx.db.query("supportCases").collect());
    expect(cases).toHaveLength(2);
  });

  it("requires Turnstile from signed-out senders when the secret is set", async () => {
    const { t, tenant } = await people();
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-test");
    const fetch = vi.fn(async () =>
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetch);
    const direct = await attempt(t.mutation(api.support.submitContact, contact));
    expect((direct as Error).message).toBe(TURNSTILE_REQUIRED);
    const missing = await attempt(t.action(api.support.submitContactVerified, contact));
    expect((missing as Error).message).toBe(TURNSTILE_REQUIRED);
    expect(fetch).not.toHaveBeenCalled();
    expect(
      await attempt(
        t.action(api.support.submitContactVerified, { ...contact, turnstileToken: "token" }),
      ),
    ).toBe("ok");
    expect(
      await attempt(t.action(api.emails.sendContactEmail, { ...contact, turnstileToken: "token" })),
    ).toBe("ok");
    expect(fetch).toHaveBeenCalledTimes(2);
    // Signed-in senders are identified, so they need no token.
    expect(await attempt(tenant.mutation(api.support.submitContact, contact))).toBe("ok");
  });
});

describe("housing requests (04 H3)", () => {
  const criteria = (userId: string) => ({
    userId: userId as never,
    city: "Austin",
    state: "TX",
    moveInDate: midnight + 40 * DAY,
    duration: 2,
    maxBudget: 2500,
    bedrooms: 1,
    petFriendly: false,
    description: "Synthetic request",
  });

  it("keeps at most 5 open requests per traveler", async () => {
    const { t, tenant, ids } = await people();
    const made = [];
    for (let i = 0; i < 5; i++)
      made.push(await tenant.mutation(api.housingRequests.create, criteria(ids.tenant)));
    const refused = await attempt(tenant.mutation(api.housingRequests.create, criteria(ids.tenant)));
    expect(isUserError(refused)).toBe(true);
    expect((refused as Error).message).toContain("up to 5 open housing requests");
    await tenant.mutation(api.housingRequests.close, { id: made[0] });
    expect(
      await attempt(tenant.mutation(api.housingRequests.create, criteria(ids.tenant))),
    ).toBe("ok");
    const open = await t.run(async (ctx) =>
      (await ctx.db.query("housingRequests").collect()).filter((r) => r.status === "open"),
    );
    expect(open).toHaveLength(5);
  });

  it("limits agencies to 3 batches a day", async () => {
    const { agency, ids } = await people();
    const batch = {
      ...criteria(ids.agency),
      agencyName: "Synthetic Staffing",
      travelers: [
        {
          name: "Nurse A",
          moveInDate: midnight + 40 * DAY,
          moveOutDate: midnight + 100 * DAY,
        },
      ],
    };
    const { duration: _duration, moveInDate: _moveIn, ...rest } = batch;
    const args = { ...rest, duration: 2, moveInDate: midnight + 40 * DAY };
    for (let i = 0; i < 3; i++)
      expect(await attempt(agency.mutation(api.housingRequests.createAgency, args))).toBe("ok");
    const refused = await attempt(agency.mutation(api.housingRequests.createAgency, args));
    expect(isUserError(refused)).toBe(true);
    expect((refused as Error).message).toContain("3 batches");
    vi.setSystemTime(start + DAY);
    expect(await attempt(agency.mutation(api.housingRequests.createAgency, args))).toBe("ok");
  });
});

describe("market demand recording (04 M3)", () => {
  const shape = {
    city: "Austin",
    state: "TX",
    bedrooms: "1",
    budget: "$2,000–2,999",
    types: [],
    amenities: [],
    pets: false,
    lead: "30–89 days",
    duration: "61–90 days",
  };
  const uuid = (n: number) =>
    `${n.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;

  it("shards the platform-wide row and stops anonymous recording at the global cap", async () => {
    const { t, tenant } = await people();
    expect(await t.mutation(api.marketInsights.recordSearch, { clientId: uuid(1), shape })).toBe(true);
    const scopes = await t.run(async (ctx) =>
      (await ctx.db.query("marketDemandDays").collect()).map((r) => r.scope),
    );
    expect(scopes.some((s) => /\|all#[0-7]$/.test(s))).toBe(true);
    expect(scopes).not.toContain("test|all");
    // Exhaust every shard's daily anonymous budget.
    await t.run(async (ctx) => {
      for (let n = 0; n < 8; n++) {
        const key = `market:search:anon:${n}`;
        const row = await ctx.db
          .query("rateLimits")
          .withIndex("by_key", (q) => q.eq("key", key))
          .unique();
        if (row) await ctx.db.patch(row._id, { count: 250 });
        else
          await ctx.db.insert("rateLimits", {
            key,
            windowStart: windowStart(DAY),
            count: 250,
          });
      }
    });
    const before = await t.run((ctx) => ctx.db.query("marketDemandDays").collect());
    for (let i = 2; i < 6; i++)
      expect(
        await t.mutation(api.marketInsights.recordSearch, { clientId: uuid(i), shape }),
      ).toBe(false);
    expect(await t.run((ctx) => ctx.db.query("marketDemandDays").collect())).toEqual(before);
    // Signed-in searches are counted per account, outside the anonymous budget.
    expect(
      await tenant.mutation(api.marketInsights.recordSearch, { clientId: uuid(9), shape }),
    ).toBe(true);
    // A new browser id does not buy a second count for the same account.
    expect(
      await tenant.mutation(api.marketInsights.recordSearch, { clientId: uuid(10), shape }),
    ).toBe(false);
  });
});

describe("geocoding budgets (04 M4)", () => {
  it("keeps anonymous place searches from using the hosts' daily budget", async () => {
    const { t, owner } = await people();
    const day = new Date(start).toISOString().slice(0, 10);
    await t.run((ctx) =>
      ctx.db.insert("counters", { name: `geocoding:anon:${day}`, value: 50 }),
    );
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const refused = await attempt(
      t.action(api.geo.searchPlaces, { text: "Austin, TX", consent: true }),
    );
    expect((refused as Error).message).toContain("daily limit");
    expect(fetch).not.toHaveBeenCalled();
    expect(await attempt(owner.mutation(internal.geo.reserve, { purpose: "host" }))).toBe("ok");
    expect(await attempt(owner.mutation(internal.geo.reserve, { purpose: "search" }))).toBe("ok");
    const names = await t.run(async (ctx) =>
      (await ctx.db.query("counters").collect()).map((c) => `${c.name}=${c.value}`).sort(),
    );
    expect(names).toEqual([
      `geocoding:anon:${day}=50`,
      `geocoding:host:${day}=1`,
      `geocoding:search:${day}=1`,
    ]);
    vi.unstubAllGlobals();
  });
});

describe("saved searches and profiles (04 L11, L2)", () => {
  it("keeps at most 25 saved searches per account", async () => {
    const { tenant, ids } = await people();
    for (let i = 0; i < 25; i++)
      await tenant.mutation(api.savedSearches.save, { userId: ids.tenant, name: `Search ${i}` });
    const refused = await attempt(
      tenant.mutation(api.savedSearches.save, { userId: ids.tenant, name: "One more" }),
    );
    expect((refused as Error).message).toContain("up to 25 saved searches");
  });

  it("caps profile text and refuses staff-like display names", async () => {
    const { tenant, ids } = await people();
    const long = await attempt(
      tenant.mutation(api.users.updateProfile, { userId: ids.tenant, bio: "x".repeat(2001) }),
    );
    expect((long as Error).message).toBe("Bio can be at most 2000 characters.");
    const staff = await attempt(
      tenant.mutation(api.users.updateProfile, { userId: ids.tenant, displayName: "Getaway Support" }),
    );
    expect((staff as Error).message).toContain("does not look like Getaway staff");
    expect(
      await attempt(
        tenant.mutation(api.users.updateProfile, { userId: ids.tenant, displayName: "Jordan" }),
      ),
    ).toBe("ok");
  });
});
