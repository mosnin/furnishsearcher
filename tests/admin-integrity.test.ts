import { createFunctionHandle } from "convex/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, components, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { USER_SEARCH_MIGRATION, userSearchText } from "../convex/lib/userSearch";
import { QA_NOW, seedQaWorld, type QaWorld } from "./helpers/qa-world";
import { authUser } from "./helpers/auth";

/**
 * Backend integrity of the admin consoles: the indexed account name search
 * and its backfill, the suspended filter and count, and the audit type filter.
 */
const modules = import.meta.glob("../convex/**/*.ts");
const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
const DAY = 86_400_000;
const page = (numItems = 20, cursor: string | null = null) => ({
  paginationOpts: { cursor, numItems },
});

beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
});
beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
  send.mockReset();
  send.mockResolvedValue({ data: { id: "email" }, error: null });
});
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function world() {
  const w = await seedQaWorld(modules);
  await settle(w);
  return w;
}
const settle = (w: QaWorld) => w.t.finishAllScheduledFunctions(vi.runAllTimers);

/** Accounts newer than the QA people, so those fall past the first page. */
async function crowd(w: QaWorld, count: number) {
  await w.t.run(async (ctx) => {
    for (let i = 0; i < count; i++)
      await ctx.db.insert("users", {
        role: "tenant",
        name: `Guest ${i}`,
        email: `guest${i}@example.test`,
        createdAt: QA_NOW - DAY + i,
      });
  });
}

async function backfill(w: QaWorld) {
  await w.t.mutation(internal.users.backfillSearchText, {});
  await settle(w);
}

const names = (result: { page: { name: string }[] }) => result.page.map((row) => row.name);

describe("admin account name search (search_people)", () => {
  it("builds lowercased, deduplicated text from every name and the email", () => {
    expect(
      userSearchText({
        name: "Maya Chen",
        displayName: "Maya Chen",
        firstName: "Maya",
        lastName: " Chen ",
        email: "Maya.Chen@example.test",
      }),
    ).toBe("maya chen maya chen maya.chen@example.test");
  });

  it("finds a name on any page once the backfill completes; before it, pages scan newest first", async () => {
    const w = await world();
    await crowd(w, 30);
    const search = (args: Record<string, unknown> = {}) =>
      w.as.admin.query(api.admin.users, { ...page(20), search: "chen", ...args });

    // Before: the newest 20 rows hold no match, so the first page is short.
    const before = await search();
    expect(before.page).toEqual([]);
    expect(before.isDone).toBe(false);

    await backfill(w);
    const after = await search();
    expect(names(after)).toEqual(["Maya Chen"]);
    expect(after.continueCursor.startsWith("ppl:")).toBe(true);
    // Email words match too, and the role filter is applied by the index.
    expect(names(await search({ search: "jordan.lee" }))).toEqual(["Jordan Lee"]);
    expect(names(await search({ role: "landlord" }))).toEqual(["Maya Chen"]);
    expect(await search({ role: "tenant" })).toMatchObject({ page: [] });
    // The adminAccounts console shares the same page builder.
    expect(
      names(await w.as.admin.query(api.adminAccounts.list, { ...page(20), search: "rivera" })),
    ).toEqual(["Sam Rivera"]);
  });

  it("a cursor from before the backfill finished restarts the search instead of failing", async () => {
    const w = await world();
    await crowd(w, 30);
    const first = await w.as.admin.query(api.admin.users, { ...page(20), search: "chen" });
    expect(first.continueCursor.startsWith("ppl:")).toBe(false);
    await backfill(w);
    const next = await w.as.admin.query(api.admin.users, {
      ...page(20, first.continueCursor),
      search: "chen",
    });
    expect(names(next)).toEqual(["Maya Chen"]);
    // And a tagged cursor reaching the scan path (no search) restarts it too.
    const plain = await w.as.admin.query(api.admin.users, page(5, "ppl:stale"));
    expect(plain.page).toHaveLength(5);
  });

  it("backfills in bounded pages that reschedule themselves, then marks the migration complete", async () => {
    const w = await world();
    await crowd(w, 130);
    const migration = () =>
      w.t.run((ctx) =>
        ctx.db
          .query("dataMigrations")
          .withIndex("by_name", (q) => q.eq("name", USER_SEARCH_MIGRATION))
          .unique(),
      );
    await w.t.mutation(internal.users.backfillSearchText, {});
    expect(await migration()).toMatchObject({ complete: false });
    const scheduled = await w.t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(scheduled.some((s) => s.name.includes("backfillSearchText"))).toBe(true);
    await settle(w);
    expect(await migration()).toMatchObject({ complete: true });
    const missing = await w.t.run(async (ctx) =>
      (await ctx.db.query("users").collect()).filter((u) => !u.searchText),
    );
    expect(missing).toEqual([]);
    // A completed migration is a no-op.
    await w.t.mutation(internal.users.backfillSearchText, {});
    expect(await migration()).toMatchObject({ complete: true });
  });

  it("keeps searchText current on every name and email write path", async () => {
    const w = await world();
    await backfill(w);
    const found = async (term: string) =>
      names(await w.as.admin.query(api.admin.users, { ...page(20), search: term }));

    // Profile edit by the account owner.
    await w.as.tenant.mutation(api.users.updateProfile, {
      userId: w.ids.tenant,
      displayName: "Jordie Okafor",
    });
    expect(await found("okafor")).toEqual(["Jordie Okafor"]);

    // Admin rename.
    await w.as.admin.mutation(api.adminAccounts.update, {
      userId: w.ids.traveler2,
      name: "Priya Banerjee",
      role: "tenant",
    });
    expect(await found("banerjee")).toEqual(["Priya Banerjee"]);

    // Better Auth user update (name and verified email), through the trigger.
    await w.t.action(async (ctx) => {
      await ctx.runMutation(components.betterAuth.adapter.updateOne, {
        input: {
          model: "user",
          where: [{ field: "_id", value: w.auth.landlord.authUserId }],
          update: {
            name: "Maya Castillo",
            email: "maya.castillo@example.test",
            emailVerified: true,
            updatedAt: Date.now(),
          },
        },
        onUpdateHandle: await createFunctionHandle(internal.auth.onUpdate),
      });
    });
    const landlord = await w.t.run((ctx) => ctx.db.get(w.ids.landlord));
    expect(landlord?.searchText).toContain("maya castillo");
    expect(landlord?.searchText).toContain("maya.castillo@example.test");
    expect(await found("castillo")).toEqual(["Maya Castillo"]);

    // A new account created at first sign-in.
    const fresh = await authUser(w.t, { email: "nadia.park@example.test", name: "Nadia Park" });
    await fresh.as.mutation(api.users.ensureCurrent, {});
    expect(await found("nadia")).toEqual(["Nadia Park"]);

    // The client view of an account never carries the index text.
    const view = (await w.as.tenant.query(api.users.current, {})) as Record<string, unknown>;
    expect(view).not.toHaveProperty("searchText");
  });
});

describe("suspended accounts", () => {
  const suspend = (w: QaWorld, userId: Id<"users">) =>
    w.as.admin.mutation(api.admin.suspendUser, { userId, reason: "Repeated spam" });

  it("the status filter pages suspended accounts through the index, most recent first", async () => {
    const w = await world();
    await crowd(w, 30);
    await suspend(w, w.ids.tenant);
    vi.setSystemTime(QA_NOW + 60_000);
    await suspend(w, w.ids.traveler2);
    vi.setSystemTime(QA_NOW);
    const result = await w.as.admin.query(api.admin.users, { ...page(20), status: "suspended" });
    expect(result.page.map((row) => row.id)).toEqual([w.ids.traveler2, w.ids.tenant]);
    expect(result.isDone).toBe(true);
    const newest = await w.as.admin.query(api.admin.users, {
      ...page(1),
      status: "suspended",
    });
    expect(newest.page.map((row) => row.id)).toEqual([w.ids.traveler2]);
    expect(newest.isDone).toBe(false);
  });

  it("the overview count leaves out suspended accounts their owner deleted", async () => {
    const w = await world();
    await suspend(w, w.ids.tenant);
    await suspend(w, w.ids.traveler2);
    await settle(w);
    const overview = () => w.as.admin.query(api.admin.overview, {});
    expect(await overview()).toMatchObject({
      suspendedUsers: 2,
      suspended: { count: 2, capped: false },
    });
    // The owner deletes the sign-in account while suspended (offboarding).
    await w.t.action(async (ctx) => {
      await ctx.runMutation(components.betterAuth.adapter.deleteOne, {
        input: { model: "user", where: [{ field: "_id", value: w.auth.tenant.authUserId }] },
        onDeleteHandle: await createFunctionHandle(internal.auth.onDelete),
      });
    });
    await settle(w);
    expect((await w.t.run((ctx) => ctx.db.get(w.ids.tenant)))?.offboardedAt).toBeDefined();
    expect(await overview()).toMatchObject({
      suspendedUsers: 1,
      suspended: { count: 1, capped: false },
    });
    // Lifting the remaining suspension brings it to zero, never below.
    await w.as.admin.mutation(api.admin.unsuspendUser, { userId: w.ids.traveler2 });
    expect(await overview()).toMatchObject({ suspendedUsers: 0, suspended: { count: 0 } });
  });

  it("caps the count and flags it, so the console shows 200+", async () => {
    const w = await world();
    await w.t.run(async (ctx) => {
      for (let i = 0; i < 205; i++)
        await ctx.db.insert("users", {
          role: "tenant",
          name: `Spammer ${i}`,
          email: `spam${i}@example.test`,
          createdAt: QA_NOW - DAY,
          suspendedAt: QA_NOW - i,
          suspendedReason: "Spam",
        });
    });
    expect(await w.as.admin.query(api.admin.overview, {})).toMatchObject({
      suspendedUsers: 200,
      suspended: { count: 200, capped: true },
      capped: true,
    });
  });
});

describe("audit log type filter", () => {
  it("pages one target type newest first through by_target_type, never short", async () => {
    const w = await world();
    await w.t.run(async (ctx) => {
      // Many rows of another type between the ones asked for.
      for (let i = 0; i < 60; i++)
        await ctx.db.insert("auditLog", {
          action: "listing.approve",
          targetType: "listings",
          targetId: `listing-${i}`,
          createdAt: QA_NOW - 1000 + i,
        });
      for (let i = 0; i < 3; i++)
        await ctx.db.insert("auditLog", {
          action: "waitlist.invite",
          targetType: "waitlist",
          targetId: `waitlist-${i}`,
          createdAt: QA_NOW - 2000 + i,
        });
    });
    const first = await w.as.admin.query(api.admin.auditLog, {
      ...page(2),
      targetType: "waitlist",
    });
    expect(first.page.map((row) => row.targetId)).toEqual(["waitlist-2", "waitlist-1"]);
    const second = await w.as.admin.query(api.admin.auditLog, {
      ...page(2, first.continueCursor),
      targetType: "waitlist",
    });
    expect(second.page.map((row) => row.targetId)).toEqual(["waitlist-0"]);
    expect(second.isDone).toBe(true);
  });
});
