/**
 * Legacy (pre-Better Auth) account migration: M1 import, M2 linking, operator
 * reviews and M3 switch-off. This is the one test file that writes legacy fields.
 */
import { convexTest, type TestConvex } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { authUser } from "./helpers/auth";
import { createFunctionHandle } from "convex/server";
import { components } from "../convex/_generated/api";

const modules = import.meta.glob("../convex/**/*.ts");
type T = TestConvex<typeof schema>;
const DAY = 86_400_000;

afterEach(() => vi.unstubAllEnvs());

type Legacy = {
  email?: string;
  role?: "tenant" | "landlord" | "admin";
  offboardedAt?: number;
  suspendedAt?: number;
  authUserId?: string;
};

/** A legacy (pre-migration) row: no `authUserId`, an imported verified email. */
async function legacyRow(
  t: T,
  legacyId: string,
  { email, role = "landlord", ...rest }: Legacy = {},
) {
  return t.run((ctx) =>
    ctx.db.insert("users", {
      clerkId: legacyId,
      legacyVerifiedEmail: email,
      role,
      name: "Legacy " + legacyId,
      // users.email was client-supplied before the migration and is not proof.
      email: email ?? "self-entered@example.test",
      createdAt: Date.now() - 400 * DAY,
      ...rest,
    }),
  );
}

async function listingFor(
  t: T,
  landlordId: Id<"users">,
) {
  return t.run((ctx) =>
    ctx.db.insert("listings", {
      landlordId,
      title: "Legacy owner's rental",
      description: "Test only",
      address: "Private fixture street",
      city: "Austin",
      state: "TX",
      zip: "78701",
      price: 1800,
      bedrooms: 1,
      bathrooms: 1,
      propertyType: "Apartment",
      amenities: [],
      photos: [],
      petFriendly: false,
      utilitiesIncluded: true,
      parkingIncluded: true,
      availableFrom: Date.now(),
      minStay: 1,
      status: "active",
      createdAt: Date.now(),
      views: 0,
    }),
  );
}

const reviews = (t: T) =>
  t.run((ctx) => ctx.db.query("authLinkReviews").collect());
const usersWithEmail = (t: T, email: string) =>
  t.run(async (ctx) =>
    (await ctx.db.query("users").collect()).filter((u) => u.email === email),
  );

describe("ensureCurrent: legacy account linking (02 section 6, M2)", () => {
  it("links exactly one verified legacy match, keeping its id, role and listings", async () => {
    const t = convexTest(schema, modules);
    const legacy = await legacyRow(t, "legacy_owner", {
      email: "owner@example.test",
    });
    const listingId = await listingFor(t, legacy);
    // Mixed case at the provider still matches the canonical imported email.
    const signIn = await authUser(t, { email: "Owner@Example.TEST" });
    const { status, user } = await signIn.as.mutation(
      api.users.ensureCurrent,
      {},
    );
    expect(status).toBe("ready");
    expect(user?._id).toBe(legacy);
    expect(user?.role).toBe("landlord");
    const row = await t.run((ctx) => ctx.db.get(legacy));
    expect(row).toMatchObject({
      authUserId: signIn.authUserId,
      email: "owner@example.test",
      role: "landlord",
    });
    expect((await t.run((ctx) => ctx.db.get(listingId)))?.landlordId).toBe(
      legacy,
    );
    expect(await usersWithEmail(t, "owner@example.test")).toHaveLength(1);
  });

  it("sends a single admin match to operator review instead of linking it", async () => {
    const t = convexTest(schema, modules);
    const admin = await legacyRow(t, "legacy_admin", {
      email: "staff@example.test",
      role: "admin",
    });
    const signIn = await authUser(t, { email: "staff@example.test" });
    const result = await signIn.as.mutation(api.users.ensureCurrent, {});
    expect(result).toEqual({ status: "link_review", user: null });
    expect((await t.run((ctx) => ctx.db.get(admin)))?.authUserId).toBe(
      undefined,
    );
    // Nothing usable exists for this subject until an operator decides.
    expect(await signIn.as.query(api.users.current, {})).toBeNull();
    // A retry does not open a second review.
    await signIn.as.mutation(api.users.ensureCurrent, {});
    const open = await reviews(t);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      authUserId: signIn.authUserId,
      reason: "admin_account",
      candidateIds: [admin],
    });
    // The operator's approval links the row; its role is unchanged, not granted.
    await t.mutation(internal.authMigration.approveLink, {
      reviewId: open[0]._id,
      userId: admin,
    });
    expect(await signIn.as.query(api.users.current, {})).toMatchObject({
      _id: admin,
      role: "admin",
    });
    await expect(
      t.mutation(internal.authMigration.approveLink, {
        reviewId: open[0]._id,
        userId: admin,
      }),
    ).rejects.toThrow("not open");
  });

  it("sends an ambiguous match to review, and approval only accepts a listed candidate", async () => {
    const t = convexTest(schema, modules);
    const a = await legacyRow(t, "legacy_a", { email: "twin@example.test" });
    const b = await legacyRow(t, "legacy_b", {
      email: "twin@example.test",
      role: "tenant",
    });
    const stranger = await legacyRow(t, "legacy_c", {
      email: "stranger@example.test",
    });
    const signIn = await authUser(t, { email: "twin@example.test" });
    expect(
      (await signIn.as.mutation(api.users.ensureCurrent, {})).status,
    ).toBe("link_review");
    const [review] = await reviews(t);
    expect(review.reason).toBe("ambiguous");
    expect([...review.candidateIds].sort()).toEqual([a, b].sort());
    await expect(
      t.mutation(internal.authMigration.approveLink, {
        reviewId: review._id,
        userId: stranger,
      }),
    ).rejects.toThrow("candidate");
    await t.mutation(internal.authMigration.dismissLinkReview, {
      reviewId: review._id,
    });
    expect(
      (await t.run((ctx) => ctx.db.get(review._id)))?.resolution,
    ).toBe("dismissed");
    // After a dismissal the next sign-in gets a separate, new account instead of a
    // fresh review every time; the legacy rows stay untouched.
    const after = await signIn.as.mutation(api.users.ensureCurrent, {});
    expect(after.status).toBe("pending_type");
    expect([a, b, stranger]).not.toContain(after.user?._id);
    expect(after.user?.role).toBe("tenant");
    const again = await signIn.as.mutation(api.users.ensureCurrent, {});
    expect(again.user?._id).toBe(after.user?._id);
    expect(await reviews(t)).toHaveLength(1);
    for (const row of [a, b])
      expect((await t.run((ctx) => ctx.db.get(row)))?.authUserId).toBe(
        undefined,
      );
  });

  it("gives a dismissed admin match a new traveler account, never the admin row", async () => {
    const t = convexTest(schema, modules);
    const admin = await legacyRow(t, "legacy_admin2", {
      email: "boss@example.test",
      role: "admin",
    });
    const signIn = await authUser(t, { email: "boss@example.test" });
    expect(
      (await signIn.as.mutation(api.users.ensureCurrent, {})).status,
    ).toBe("link_review");
    const [review] = await reviews(t);
    await t.mutation(internal.authMigration.dismissLinkReview, {
      reviewId: review._id,
    });
    const after = await signIn.as.mutation(api.users.ensureCurrent, {});
    expect(after).toMatchObject({ status: "pending_type" });
    expect(after.user?._id).not.toBe(admin);
    expect(after.user?.role).toBe("tenant");
    expect(await reviews(t)).toHaveLength(1);
  });

  it("never links an offboarded or tombstoned candidate; those sign-ins get a new account", async () => {
    const t = convexTest(schema, modules);
    const offboarded = await legacyRow(t, "legacy_gone", {
      email: "gone@example.test",
      offboardedAt: Date.now() - DAY,
    });
    const tombstoned = await legacyRow(t, "legacy_tomb", {
      email: "tomb@example.test",
    });
    await t.run((ctx) =>
      ctx.db.insert("clerkContactSnapshots", {
        clerkId: "legacy_tomb",
        mode: "test",
        instanceId: "legacy",
        updatedAt: Date.now() - DAY,
        eventAt: Date.now() - DAY,
        deleted: true,
        uncertain: false,
        emailHash: null,
        phoneHash: null,
        eventId: "evt_legacy",
        appliedAt: Date.now() - DAY,
      }),
    );
    for (const [email, row] of [
      ["gone@example.test", offboarded],
      ["tomb@example.test", tombstoned],
    ] as const) {
      const signIn = await authUser(t, { email });
      const { status, user } = await signIn.as.mutation(
        api.users.ensureCurrent,
        {},
      );
      // A separate, new account; the removed row stays untouched.
      expect(status).toBe("pending_type");
      expect(user?._id).not.toBe(row);
      expect((await t.run((ctx) => ctx.db.get(row)))?.authUserId).toBe(
        undefined,
      );
    }
    expect(await reviews(t)).toEqual([]);
  });

  it("refuses a sign-in whose email matches a suspended legacy account, creating nothing", async () => {
    const t = convexTest(schema, modules);
    const suspended = await legacyRow(t, "legacy_suspended", {
      email: "held@example.test",
      suspendedAt: Date.now() - DAY,
    });
    // Suspended and later deleted: deleting the account does not clear the suspension.
    const deleted = await legacyRow(t, "legacy_suspended_gone", {
      email: "held-gone@example.test",
      suspendedAt: Date.now() - 2 * DAY,
      offboardedAt: Date.now() - DAY,
    });
    // An ordinary candidate next to a suspended one does not open a way around it.
    await legacyRow(t, "legacy_held_twin", { email: "held@example.test" });
    const signIns: Record<string, Awaited<ReturnType<typeof authUser>>> = {};
    for (const [email, row] of [
      ["held@example.test", suspended],
      ["held-gone@example.test", deleted],
    ] as const) {
      const signIn = (signIns[email] = await authUser(t, { email }));
      await expect(
        signIn.as.mutation(api.users.ensureCurrent, {}),
      ).rejects.toThrow("suspended");
      // No session can be opened for this sign-in either.
      expect(
        await t.query(internal.auth.signInBlocked, {
          authUserId: signIn.authUserId,
        }),
      ).toBe(true);
      expect(await signIn.as.query(api.users.current, {})).toBeNull();
      expect((await t.run((ctx) => ctx.db.get(row)))?.authUserId).toBe(
        undefined,
      );
    }
    expect(await usersWithEmail(t, "held@example.test")).toHaveLength(2);
    expect(
      (await t.run((ctx) => ctx.db.query("users").collect())).filter(
        (u) => u.authUserId !== undefined,
      ),
    ).toEqual([]);
    expect(await reviews(t)).toEqual([]);
    // The suspension holds after the M3 switch stops linking.
    vi.stubEnv("AUTH_LEGACY_LINKING", "off");
    const held = signIns["held@example.test"];
    await expect(
      held.as.mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow("suspended");
    // Lifting the suspension lets the person link the original account.
    vi.unstubAllEnvs();
    await t.run((ctx) => ctx.db.patch(suspended, { suspendedAt: undefined }));
    await t.run((ctx) =>
      ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) => q.eq("clerkId", "legacy_held_twin"))
        .unique()
        .then((twin) => ctx.db.patch(twin!._id, { legacyVerifiedEmail: undefined })),
    );
    expect(
      await t.query(internal.auth.signInBlocked, {
        authUserId: held.authUserId,
      }),
    ).toBe(false);
    expect(
      (await held.as.mutation(api.users.ensureCurrent, {})).user?._id,
    ).toBe(suspended);
  });

  it("does not re-link an already-linked row, and approveLink refuses to", async () => {
    const t = convexTest(schema, modules);
    const first = await authUser(t, { email: "taken@example.test" });
    const legacy = await legacyRow(t, "legacy_taken", {
      email: "taken@example.test",
    });
    expect(
      (await first.as.mutation(api.users.ensureCurrent, {})).user?._id,
    ).toBe(legacy);
    // A second sign-in user with the same verified email (e.g. after an email change).
    const second = await authUser(t, { email: "taken2@example.test" });
    await t.run((ctx) =>
      ctx.db.patch(legacy, { legacyVerifiedEmail: "taken2@example.test" }),
    );
    const { status, user } = await second.as.mutation(
      api.users.ensureCurrent,
      {},
    );
    expect(status).toBe("pending_type");
    expect(user?._id).not.toBe(legacy);
    expect((await t.run((ctx) => ctx.db.get(legacy)))?.authUserId).toBe(
      first.authUserId,
    );
    const reviewId = await t.run((ctx) =>
      ctx.db.insert("authLinkReviews", {
        authUserId: "someone",
        email: "taken@example.test",
        candidateIds: [legacy],
        reason: "admin_account",
        createdAt: Date.now(),
      }),
    );
    await expect(
      t.mutation(internal.authMigration.approveLink, {
        reviewId,
        userId: legacy,
      }),
    ).rejects.toThrow("already linked");
  });

  it("does not link a different email, a plus-address variant, or the self-entered users.email", async () => {
    const t = convexTest(schema, modules);
    const legacy = await legacyRow(t, "legacy_owner", {
      email: "owner@example.test",
    });
    const selfEntered = await legacyRow(t, "legacy_unimported", {});
    for (const email of [
      "owner+alias@example.test",
      "other@example.test",
      "self-entered@example.test",
    ]) {
      const signIn = await authUser(t, { email });
      const { status, user } = await signIn.as.mutation(
        api.users.ensureCurrent,
        {},
      );
      expect(status).toBe("pending_type");
      expect([legacy, selfEntered]).not.toContain(user?._id);
    }
    expect(
      (await t.run((ctx) => ctx.db.get(legacy)))?.authUserId,
    ).toBeUndefined();
    expect(
      (await t.run((ctx) => ctx.db.get(selfEntered)))?.authUserId,
    ).toBeUndefined();
  });

  it("stops linking when AUTH_LEGACY_LINKING is off (M3)", async () => {
    const t = convexTest(schema, modules);
    vi.stubEnv("AUTH_LEGACY_LINKING", "off");
    const legacy = await legacyRow(t, "legacy_owner", {
      email: "late@example.test",
    });
    const signIn = await authUser(t, { email: "late@example.test" });
    const { user } = await signIn.as.mutation(api.users.ensureCurrent, {});
    expect(user?._id).not.toBe(legacy);
  });

  it("imports verified legacy emails (M1) without touching removed or linked rows", async () => {
    const t = convexTest(schema, modules);
    await legacyRow(t, "legacy_plain", {});
    await legacyRow(t, "legacy_gone", { offboardedAt: Date.now() });
    await legacyRow(t, "legacy_linked", { authUserId: "already" });
    const run = (clerkId: string, email: string) =>
      t.mutation(internal.authMigration.importLegacyEmail, { clerkId, email });
    expect(await run("legacy_plain", " Plain@Example.test ")).toBe("imported");
    expect(await run("legacy_plain", "plain@example.test")).toBe("unchanged");
    expect(await run("legacy_gone", "gone@example.test")).toBe("removed");
    expect(await run("legacy_linked", "linked@example.test")).toBe("linked");
    expect(await run("missing", "missing@example.test")).toBe("no_row");
    expect(await run("legacy_plain", "not an email")).toBe("invalid_email");
    const counts = await t.query(internal.authMigration.legacyCounts, {
      cursor: null,
    });
    expect(counts).toMatchObject({
      legacyUnlinked: 1,
      withVerifiedEmail: 1,
      linked: 1,
      removed: 1,
      isDone: true,
    });
  });
});

describe("legacy proofs and deletion markers", () => {
  it("honors a legacy phone proof until its own expiry, and a provider phone change does not revoke it (D2, option B)", async () => {
    vi.stubEnv("AUTH_CONTACT_MODE", "test");
    const t = convexTest(schema, modules);
    const signIn = await authUser(t, { email: "legacy-phone@example.test" });
    const now = Date.now();
    const userId = await legacyRow(t, "legacy_phone", {
      email: "legacy-phone@example.test",
    });
    await t.run((ctx) =>
      ctx.db.patch(userId, {
        phone: "+12025550123",
        phoneVerified: true,
        phoneVerificationSource: "clerk",
        phoneVerificationMode: "test",
        phoneVerifiedAt: now,
        phoneVerificationExpiresAt: now + 30 * DAY,
      }),
    );
    await signIn.as.mutation(api.users.ensureCurrent, {});
    expect(await signIn.as.query(api.users.current, {})).toMatchObject({
      _id: userId,
      phoneVerified: true,
    });
    await t.action(async (ctx) => {
      await ctx.runMutation(components.betterAuth.adapter.updateOne, {
        input: {
          model: "user",
          where: [{ field: "_id", value: signIn.authUserId }],
          update: { phoneNumber: "+12025550199", updatedAt: Date.now() },
        },
        onUpdateHandle: await createFunctionHandle(internal.auth.onUpdate),
      });
    });
    expect((await signIn.as.query(api.users.current, {}))?.phoneVerified).toBe(
      true,
    );
    await t.run((ctx) =>
      ctx.db.patch(userId, { phoneVerificationExpiresAt: Date.now() - 1 }),
    );
    expect((await signIn.as.query(api.users.current, {}))?.phoneVerified).toBe(
      false,
    );
  });

  it("backfills offboardedAt from legacy markers once, skipping rows already done", async () => {
    const t = convexTest(schema, modules);
    const deletedAt = Date.now() - 5 * DAY;
    const marked = await legacyRow(t, "legacy_marked", {});
    await t.run((ctx) => ctx.db.patch(marked, { clerkDeletedAt: deletedAt }));
    const done = await legacyRow(t, "legacy_done", {
      offboardedAt: deletedAt - DAY,
    });
    const tomb = await legacyRow(t, "legacy_tomb", {});
    await t.run((ctx) =>
      ctx.db.insert("clerkContactSnapshots", {
        clerkId: "legacy_tomb",
        mode: "test",
        instanceId: "legacy",
        updatedAt: deletedAt,
        eventAt: deletedAt,
        deleted: true,
        uncertain: false,
        emailHash: null,
        phoneHash: null,
        eventId: "evt_tomb",
        appliedAt: deletedAt,
      }),
    );
    const live = await legacyRow(t, "legacy_live", {});
    const first = await t.mutation(internal.authMigration.backfillOffboarded, {
      cursor: null,
    });
    expect(first).toEqual({ updated: 2, isDone: true });
    const rows = await t.run(async (ctx) => ({
      marked: await ctx.db.get(marked),
      done: await ctx.db.get(done),
      tomb: await ctx.db.get(tomb),
      live: await ctx.db.get(live),
    }));
    expect(rows.marked?.offboardedAt).toBe(deletedAt);
    expect(rows.tomb?.offboardedAt).toBe(deletedAt);
    expect(rows.done?.offboardedAt).toBe(deletedAt - DAY);
    expect(rows.live?.offboardedAt).toBeUndefined();
    expect(
      await t.mutation(internal.authMigration.backfillOffboarded, {
        cursor: null,
      }),
    ).toEqual({ updated: 0, isDone: true });
  });
});
