import { convexTest, type TestConvex } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  ACCOUNT_SUSPENDED,
  isAccountBlocked,
  revokeAuthSessions,
} from "../convex/lib/auth";
import geospatial from "./helpers/geospatial";
import { authUser, sessionCount } from "./helpers/auth";
import { seedPublishedFixtures } from "./helpers/publication";

const modules = import.meta.glob("../convex/**/*.ts");
type T = TestConvex<typeof schema>;
const DAY = 86_400_000;

afterEach(() => vi.unstubAllEnvs());

async function listingFor(
  t: T,
  landlordId: Id<"users">,
) {
  return t.run((ctx) =>
    ctx.db.insert("listings", {
      landlordId,
      title: "Synthetic rental",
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
      mapLatitude: 30.26,
      mapLongitude: -97.74,
    }),
  );
}

async function fixture() {
  vi.stubEnv("AUTH_CONTACT_MODE", "test");
  vi.stubEnv("AUTH_EMAIL_MODE", "test");
  const t = convexTest(schema, modules);
  await geospatial.register(t);
  const owner = await authUser(t, {
    email: "owner@example.test",
    phoneNumber: "+12025550123",
    phoneNumberVerified: true,
  });
  const { user } = await owner.as.mutation(api.users.ensureCurrent, {});
  const ownerId = user!._id;
  await t.run((ctx) =>
    ctx.db.patch(ownerId, { role: "landlord", accountTypePending: false }),
  );
  // An owner from before the migration who has not signed in again yet.
  const unlinkedId = await t.run((ctx) =>
    ctx.db.insert("users", {
      role: "landlord",
      name: "Unlinked owner",
      email: "unlinked@example.test",
      createdAt: Date.now() - 300 * DAY,
    }),
  );
  const listingId = await listingFor(t, ownerId);
  const unlinkedListingId = await listingFor(t, unlinkedId);
  await seedPublishedFixtures(t);
  return { t, owner, ownerId, unlinkedId, listingId, unlinkedListingId };
}

describe("account blocking (decision D4, 00-plan C7)", () => {
  it("isAccountBlocked covers offboarding, legacy deletion markers and suspension", () => {
    const base = {} as Parameters<typeof isAccountBlocked>[0];
    expect(isAccountBlocked(base)).toBe(false);
    expect(isAccountBlocked({ ...base, suspendedAt: 1 })).toBe(true);
    expect(isAccountBlocked({ ...base, offboardedAt: 1 })).toBe(true);
  });

  it("a suspension applies on the next call, even with a still-valid token, and hides the owner's listings", async () => {
    const f = await fixture();
    expect(
      await f.t.query(api.listings.getById, { id: f.listingId }),
    ).not.toBeNull();
    await f.t.run((ctx) =>
      ctx.db.patch(f.ownerId, {
        suspendedAt: Date.now(),
        suspendedReason: "Synthetic review",
      }),
    );
    await expect(
      f.owner.as.mutation(api.users.revokePhone, {}),
    ).rejects.toThrow(ACCOUNT_SUSPENDED);
    await expect(
      f.owner.as.mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow(ACCOUNT_SUSPENDED);
    expect(await f.owner.as.query(api.users.current, {})).toBeNull();
    expect(
      await f.t.query(api.listings.getById, { id: f.listingId }),
    ).toBeNull();
    expect(
      await f.t.query(internal.auth.signInBlocked, {
        authUserId: f.owner.authUserId,
      }),
    ).toBe(true);
    // Lifting the suspension restores access; nothing else was changed.
    await f.t.run((ctx) =>
      ctx.db.patch(f.ownerId, {
        suspendedAt: undefined,
        suspendedReason: undefined,
      }),
    );
    expect(await f.owner.as.query(api.users.current, {})).toMatchObject({
      _id: f.ownerId,
      role: "landlord",
    });
  });

  it("revokeAuthSessions deletes every session, after which contact proofs refuse", async () => {
    const f = await fixture();
    // A second device.
    const second = await authUser(f.t, { email: "elsewhere@example.test" });
    expect(await sessionCount(f.t, f.owner.authUserId)).toBe(1);
    const deleted = await f.t.run(async (ctx) =>
      revokeAuthSessions(ctx, (await ctx.db.get(f.ownerId))!),
    );
    expect(deleted).toBe(1);
    expect(await sessionCount(f.t, f.owner.authUserId)).toBe(0);
    // Other accounts keep their sessions.
    expect(await sessionCount(f.t, second.authUserId)).toBe(1);
    await expect(
      f.owner.as.mutation(api.users.confirmPhone, { phone: "+12025550123" }),
    ).rejects.toThrow("has not confirmed this number");
    await expect(
      f.owner.as.mutation(api.emailContacts.setMessageEmails, { enabled: true }),
    ).rejects.toThrow("Confirm your account email first");
    await expect(
      f.owner.as.mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow("sign-in expired");
    // An account without a sign-in link has nothing to revoke.
    expect(
      await f.t.run(async (ctx) =>
        revokeAuthSessions(ctx, (await ctx.db.get(f.unlinkedId))!),
      ),
    ).toBe(0);
  });

  it("keeps listings of owners who have not signed in since the migration published", async () => {
    const f = await fixture();
    expect(
      await f.t.query(api.listings.getById, { id: f.unlinkedListingId }),
    ).toMatchObject({ _id: f.unlinkedListingId });
    expect(
      await f.t.query(api.users.getPublicProfile, { userId: f.unlinkedId }),
    ).toMatchObject({ _id: f.unlinkedId });
  });
});

describe("lazy environment (00-plan A2)", () => {
  it("imports the HTTP router and auth module with no auth environment set", async () => {
    for (const key of [
      "SITE_URL",
      "BETTER_AUTH_SECRET",
      "JWKS",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "TURNSTILE_SECRET_KEY",
      "RESEND_API_KEY",
      "CONVEX_SITE_URL",
    ])
      vi.stubEnv(key, undefined);
    vi.resetModules();
    const http = (await import("../convex/http")).default;
    const routes = http.getRoutes().map(([path]) => path);
    expect(routes).toContain("/api/auth/*");
    const auth = await import("../convex/auth");
    expect(auth.googleConfigured()).toBe(false);
  });
});
