import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { ACCOUNT_SUSPENDED } from "../convex/lib/auth";
import { csvCell } from "../convex/lib/adminAccounts";
import { QA_NOW, seedQaWorld, type QaWorld } from "./helpers/qa-world";
import { sessionCount } from "./helpers/auth";

const modules = import.meta.glob("../convex/**/*.ts");
const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
const page = (numItems = 20) => ({ paginationOpts: { cursor: null, numItems } });

const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
});
beforeEach(() => {
  stubEnv();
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
  await w.t.finishAllScheduledFunctions(vi.runAllTimers);
  return w;
}
const settle = (w: QaWorld) => w.t.finishAllScheduledFunctions(vi.runAllTimers);
const listingStatuses = (w: QaWorld) =>
  w.t.run(async (ctx) =>
    Promise.all(w.ids.listings.map(async (id) => (await ctx.db.get(id))!.status)),
  );

describe("admin access", () => {
  it("refuses every admin function to signed-out people, travelers and owners", async () => {
    const w = await world();
    const waitlistId = await w.t.run((ctx) =>
      ctx.db.insert("waitlist", { email: "a@example.test", status: "waiting", createdAt: QA_NOW }),
    );
    const calls = (caller: QaWorld["t"]) => [
      () => caller.query(api.admin.overview, {}),
      () => caller.query(api.admin.auditLog, page()),
      () => caller.query(api.admin.users, page()),
      () => caller.query(api.admin.listings, page()),
      () => caller.query(api.admin.bookings, page()),
      () => caller.query(api.admin.waitlist, page()),
      () => caller.query(api.admin.exportWaitlist, {}),
      () => caller.mutation(api.admin.inviteFromWaitlist, { waitlistId }),
      () => caller.mutation(api.admin.suspendUser, { userId: w.ids.tenant, reason: "Spam messages" }),
      () => caller.mutation(api.admin.unsuspendUser, { userId: w.ids.tenant }),
      () => caller.query(api.adminAccounts.list, page()),
    ];
    for (const call of calls(w.t)) await expect(call()).rejects.toThrow("Please sign in");
    for (const caller of [w.as.tenant, w.as.landlord] as unknown as QaWorld["t"][])
      for (const call of calls(caller))
        await expect(call()).rejects.toThrow("Platform admin access required.");
    expect(
      await w.t.run((ctx) => ctx.db.query("auditLog").collect()),
    ).toEqual([]);
  });
});

describe("suspension", () => {
  it("blocks the account, deletes its sessions, unpublishes listings and audits; unsuspend restores", async () => {
    const w = await world();
    expect(await listingStatuses(w)).toEqual(["active", "active", "active", "inactive"]);
    expect(await sessionCount(w.t, w.auth.landlord.authUserId)).toBe(1);

    const result = await w.as.admin.mutation(api.admin.suspendUser, {
      userId: w.ids.landlord,
      reason: "Listing photos copied from another site",
    });
    expect(result).toEqual({ sessionsRevoked: 1 });
    await settle(w);

    // Refused at once, even with a still-valid token.
    await expect(
      w.as.landlord.mutation(api.savedSearches.save, {
        userId: w.ids.landlord,
        name: "x",
        city: "Austin",
        state: "TX",
      }),
    ).rejects.toThrow(ACCOUNT_SUSPENDED);
    expect(await w.as.landlord.query(api.users.current, {})).toBeNull();
    expect(await sessionCount(w.t, w.auth.landlord.authUserId)).toBe(0);
    expect(await listingStatuses(w)).toEqual(["inactive", "inactive", "inactive", "inactive"]);
    const suspended = await w.t.run((ctx) => ctx.db.get(w.ids.landlord));
    expect(suspended?.suspendedAt).toBeGreaterThanOrEqual(QA_NOW);
    expect(suspended?.suspendedReason).toBe("Listing photos copied from another site");

    const trail = await w.as.admin.query(api.admin.auditLog, {
      ...page(),
      targetType: "users",
      targetId: w.ids.landlord,
    });
    expect(trail.page).toHaveLength(1);
    expect(trail.page[0]).toMatchObject({
      actorId: w.ids.admin,
      actorName: "Sam Rivera",
      action: "user.suspend",
      targetName: "Maya Chen",
    });
    expect(JSON.parse(trail.page[0].detail!)).toEqual({
      reason: "Listing photos copied from another site",
      sessionsRevoked: 1,
    });
    expect((await w.as.admin.query(api.admin.overview, {})).suspendedUsers).toBe(1);
    const listed = await w.as.admin.query(api.admin.users, { ...page(), status: "suspended" });
    expect(listed.page.map((row) => row.id)).toEqual([w.ids.landlord]);

    await w.as.admin.mutation(api.admin.unsuspendUser, { userId: w.ids.landlord });
    await settle(w);
    expect(await w.as.landlord.query(api.users.current, {})).not.toBeNull();
    // The three approved listings go live again; the never-approved fourth one
    // stays off (reconcile files it under its real state, awaiting approval).
    const after = await listingStatuses(w);
    expect(after.slice(0, 3)).toEqual(["active", "active", "active"]);
    expect(after[3]).not.toBe("active");
    const restored = await w.t.run((ctx) => ctx.db.get(w.ids.landlord));
    expect(restored?.suspendedAt).toBeUndefined();
    expect(restored?.suspendedReason).toBeUndefined();
    expect((await w.as.admin.query(api.admin.overview, {})).suspendedUsers).toBe(0);
    const actions = (await w.as.admin.query(api.admin.auditLog, page())).page.map((r) => r.action);
    expect(actions).toEqual(["user.unsuspend", "user.suspend"]);
  });

  it("refuses unsafe or stale suspensions", async () => {
    const w = await world();
    const suspend = (userId: Id<"users">, reason = "Repeated spam") =>
      w.as.admin.mutation(api.admin.suspendUser, { userId, reason });
    await expect(suspend(w.ids.tenant, "x")).rejects.toThrow("Give a reason");
    await expect(suspend(w.ids.admin)).rejects.toThrow("your own account");
    const second = await w.t.run((ctx) =>
      ctx.db.insert("users", {
        authUserId: "second-admin",
        role: "admin",
        name: "Second admin",
        email: "second@example.test",
        createdAt: QA_NOW,
      }),
    );
    await expect(suspend(second)).rejects.toThrow("platform admin");
    await suspend(w.ids.tenant);
    await expect(suspend(w.ids.tenant)).rejects.toThrow("already suspended");
    await expect(
      w.as.admin.mutation(api.admin.unsuspendUser, { userId: w.ids.traveler2 }),
    ).rejects.toThrow("not suspended");
    // A token whose session is gone cannot act, even for an admin.
    const tokenOnly = w.t.withIdentity({ subject: w.auth.admin.authUserId, sessionId: "gone" });
    await expect(
      tokenOnly.mutation(api.admin.unsuspendUser, { userId: w.ids.tenant }),
    ).rejects.toThrow("sign-in expired");
  });
});

describe("audit coverage", () => {
  it("records role changes and renames with the acting admin", async () => {
    const w = await world();
    await w.as.admin.mutation(api.adminAccounts.update, {
      userId: w.ids.traveler2,
      name: "Priya S.",
      role: "landlord",
    });
    const rows = (
      await w.as.admin.query(api.admin.auditLog, { ...page(), actorId: w.ids.admin })
    ).page;
    expect(rows.map((r) => r.action).sort()).toEqual(["role.change", "user.rename"]);
    const role = rows.find((r) => r.action === "role.change")!;
    expect(JSON.parse(role.detail!)).toEqual({ from: "tenant", to: "landlord" });
    expect(role.targetName).toBe("Priya S.");
  });
});

describe("waitlist console", () => {
  it("lists, invites with an email and an audit row, and exports a safe CSV", async () => {
    const w = await world();
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "Getaway <hello@example.test>");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test");
    await w.t.action(api.waitlist.join, { email: "ada@example.test", name: "Ada", role: "guest" });
    vi.advanceTimersByTime(1000);
    await w.t.action(api.waitlist.join, {
      email: "mallory@example.test",
      name: '=HYPERLINK("https://evil.example","x")',
      role: "host",
      city: "Austin, TX",
    });
    await settle(w);
    send.mockClear();
    const listed = await w.as.admin.query(api.admin.waitlist, page());
    expect(listed.page.map((r) => r.email)).toEqual(["mallory@example.test", "ada@example.test"]);
    const ada = listed.page[1];
    await w.as.admin.mutation(api.admin.inviteFromWaitlist, { waitlistId: ada._id });
    await settle(w);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({
      to: "ada@example.test",
      subject: "Your Getaway invite is ready",
    });
    expect(send.mock.calls[0][0].html).toContain("https://app.example.test/sign-up");
    await expect(
      w.as.admin.mutation(api.admin.inviteFromWaitlist, { waitlistId: ada._id }),
    ).rejects.toThrow("still waiting");
    const invited = await w.as.admin.query(api.admin.waitlist, { ...page(), status: "invited" });
    expect(invited.page).toHaveLength(1);
    expect(invited.page[0]).toMatchObject({ status: "invited", invitedBy: w.ids.admin });
    const trail = await w.as.admin.query(api.admin.auditLog, page());
    expect(trail.page[0]).toMatchObject({
      action: "waitlist.invite",
      targetType: "waitlist",
      targetName: "ada@example.test",
    });

    const exported = await w.as.admin.query(api.admin.exportWaitlist, {});
    expect(exported.truncated).toBe(false);
    expect(exported.rows).toBe(2);
    const lines = exported.csv.trim().split("\r\n");
    expect(lines[0]).toBe("email,name,role,city,source,referred_by,status,joined_at,invited_at");
    expect(lines[1]).toContain(`"'=HYPERLINK(""https://evil.example"",""x"")"`);
    expect(lines[1]).toContain('"Austin, TX"');
    expect(lines[2]).toMatch(/^ada@example\.test,Ada,guest,,,,invited,/);
    expect(csvCell("-1+1")).toBe("'-1+1");
    expect(csvCell("@cmd")).toBe("'@cmd");
  });
});

describe("bounded consoles", () => {
  it("overview counts through indexes and returns a 30-day series", async () => {
    const w = await world();
    const o = await w.as.admin.query(api.admin.overview, {});
    expect(o.users).toEqual({
      tenant: { count: 2, capped: false },
      landlord: { count: 1, capped: false },
      admin: { count: 1, capped: false },
    });
    expect(o.listings.active.count).toBe(3);
    expect(o.listings.inactive.count).toBe(1);
    expect(o.pendingRequests).toEqual({ count: 1, capped: false });
    expect(o.capped).toBe(false);
    expect(o.series).toHaveLength(30);
    expect(o.series.at(-1)!.day).toBe(Math.floor(QA_NOW / 86_400_000) * 86_400_000);
  });

  it("bookings console projects names and filters by status", async () => {
    const w = await world();
    const pending = await w.as.admin.query(api.admin.bookings, { ...page(), status: "pending" });
    expect(pending.page).toHaveLength(1);
    expect(pending.page[0]).toMatchObject({
      status: "pending",
      listingTitle: "Sunlit South Congress loft",
      listingCity: "Austin, TX",
      tenantName: "Jordan Lee",
      landlordName: "Maya Chen",
    });
    expect(
      (await w.as.admin.query(api.admin.bookings, { ...page(), status: "accepted" })).page,
    ).toEqual([]);
  });

  it("users and listings are paginated, projected and searchable", async () => {
    const w = await world();
    const first = await w.as.admin.query(api.admin.users, page(2));
    expect(first.page).toHaveLength(2);
    expect(first.isDone).toBe(false);
    for (const row of first.page) {
      expect(row).not.toHaveProperty("authUserId");
      expect(row).not.toHaveProperty("phone");
    }
    // An email search is an exact indexed lookup, independent of paging.
    const byEmail = await w.as.admin.query(api.admin.users, {
      ...page(1),
      search: "MAYA.CHEN@example.test",
    });
    expect(byEmail).toMatchObject({ isDone: true });
    expect(byEmail.page.map((r) => r.name)).toEqual(["Maya Chen"]);
    await expect(
      w.as.admin.query(api.admin.users, { ...page(), search: "maya@" }),
    ).rejects.toThrow("complete email");
    const byName = await w.as.admin.query(api.admin.users, { ...page(), search: "jordan" });
    expect(byName.page.map((r) => r.name)).toEqual(["Jordan Lee"]);

    const listings = await w.as.admin.query(api.admin.listings, page(2));
    expect(listings.page).toHaveLength(2);
    expect(listings.page[0]).not.toHaveProperty("address");
    expect(listings.page[0]).toMatchObject({ landlordName: "Maya Chen", landlordSuspended: false });
    const inactive = await w.as.admin.query(api.admin.listings, { ...page(), status: "inactive" });
    expect(inactive.page).toHaveLength(1);
  });
});

describe("static gates", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    });
  const root = join(__dirname, "..");

  it("no admin page reads a whole table", () => {
    for (const file of files(join(root, "app/dashboard/admin"))) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/api\.(listings|users)\.getAll\b/);
    }
  });

  it("no transactional email names a third-party domain", () => {
    for (const file of files(join(root, "convex")).filter((f) => f.endsWith(".ts")))
      expect(readFileSync(file, "utf8").toLowerCase(), file).not.toContain("furnishfinder");
  });
});

describe("audit log type filter (review regression)", () => {
  it("returns only rows of the chosen target type when no target id is given", async () => {
    const w = await world();
    await w.as.admin.mutation(api.admin.suspendUser, {
      userId: w.ids.landlord,
      reason: "Listing photos copied from another site",
    });
    await settle(w);
    await w.t.run((ctx) =>
      ctx.db.insert("auditLog", {
        actorId: w.ids.admin,
        action: "listing.hold",
        targetType: "listings",
        targetId: w.ids.listings[0],
        createdAt: QA_NOW + 1,
      }),
    );
    const listings = await w.as.admin.query(api.admin.auditLog, {
      ...page(),
      targetType: "listings",
    });
    expect(listings.page.map((r) => r.action)).toEqual(["listing.hold"]);
    const users = await w.as.admin.query(api.admin.auditLog, {
      ...page(),
      targetType: "users",
    });
    expect(users.page.map((r) => r.action)).toEqual(["user.suspend"]);
    const everything = await w.as.admin.query(api.admin.auditLog, page());
    expect(everything.page.map((r) => r.action).sort()).toEqual(["listing.hold", "user.suspend"]);
  });
});

describe("admin access coverage (review regression)", () => {
  it("the access test names every public function admin.ts exports", () => {
    const source = readFileSync(join(__dirname, "../convex/admin.ts"), "utf8");
    const exported = [...source.matchAll(/^export const (\w+) = (?:query|mutation|action)\(/gm)]
      .map((m) => m[1])
      .sort();
    const tested = readFileSync(__filename, "utf8");
    for (const fn of exported) expect(tested, `admin.${fn} is not in the access test`).toContain(`api.admin.${fn},`);
    expect(exported.length).toBeGreaterThanOrEqual(10);
  });
});
