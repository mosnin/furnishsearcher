import { seedPublishedFixtures } from "./helpers/publication";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { authUser, registerAuth } from "./helpers/auth";
import { revokeAuthSessions } from "../convex/lib/auth";
import {
  canonicalPhone,
  phoneIsConfirmed,
  PHONE_PROOF_LIFETIME,
} from "../lib/contact-verification";

const modules = import.meta.glob("../convex/**/*.ts");
const now = Date.UTC(2026, 9, 24),
  phone = "+14155552671",
  otherPhone = "+442079460123";
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
async function fixture() {
  const t = convexTest(schema, modules);
  // The tenant's Better Auth user has verified this number by SMS code.
  const signedIn = await authUser(t, {
    email: "qa@example.test",
    phoneNumber: phone,
    phoneNumberVerified: true,
  });
  const ids = await t.run(async (ctx) => {
    const user = await ctx.db.insert("users", {
      authUserId: signedIn.authUserId,
      role: "tenant",
      name: "Synthetic tenant",
      email: "qa@example.test",
      createdAt: now,
      phone,
      phoneVerified: true,
    });
    const owner = await ctx.db.insert("users", {
      authUserId: "owner",
      role: "landlord",
      name: "Synthetic owner",
      email: "owner@example.test",
      createdAt: now,
    });
    const request = await ctx.db.insert("housingRequests", {
      userId: user,
      city: "Austin",
      state: "TX",
      moveInDate: now + 60 * 86400000,
      duration: 1,
      maxBudget: 2000,
      bedrooms: 1,
      petFriendly: false,
      description: "Synthetic request",
      status: "open",
      createdAt: now,
      contactPreference: "phone",
      contactPhoneRevision: 0,
    });
    await ctx.db.insert("housingRequestDeliveries", {
      requestId: request,
      landlordId: owner,
      createdAt: now,
      emailStatus: "unconfigured",
    });
    const listing = await ctx.db.insert("listings", {
      landlordId: owner,
      title: "Synthetic matched phone rental",
      description: "Test only",
      address: "Private synthetic street",
      city: "Austin",
      state: "TX",
      zip: "78701",
      price: 1500,
      bedrooms: 1,
      bathrooms: 1,
      propertyType: "Apartment",
      amenities: [],
      photos: [],
      petFriendly: false,
      utilitiesIncluded: true,
      parkingIncluded: false,
      availableFrom: now,
      minStay: 1,
      status: "active",
      createdAt: now,
      views: 0,
    });
    await ctx.db.insert("housingRequestMatches", {
      requestId: request,
      listingId: listing,
      landlordId: owner,
      kind: "matched",
      createdAt: now,
    });
    return { user, owner, request, listing };
  });
  await seedPublishedFixtures(t);
  const tenant = signedIn.as,
    owner = t.withIdentity({ subject: "owner" });
  const setAuthUser = (update: {
    phoneNumber?: string | null;
    phoneNumberVerified?: boolean;
  }) =>
    t.mutation(registerAuth(t).adapter.updateOne, {
      input: {
        model: "user",
        where: [{ field: "_id", value: signedIn.authUserId }],
        update,
      },
    });
  const shared = async () =>
    (
      await owner.query(api.housingRequests.leadContact, {
        requestId: ids.request,
        listingId: ids.listing,
      })
    ).phone;
  return { t, ids, signedIn, tenant, owner, setAuthUser, shared };
}
it("normalizes formatting while requiring an explicit valid country code", () => {
  expect(canonicalPhone(" +1 (415) 555-2671 ")).toBe(phone);
  for (const value of [
    "4155552671",
    "+012345678",
    "+123",
    "+1234567890123456",
    "+1/4155552671",
    "tel:" + phone,
  ])
    expect(() => canonicalPhone(value)).toThrow();
});
it("ignores legacy flags and accepts only an exact signed verified number", async () => {
  const { tenant, shared } = await fixture();
  expect(
    (await tenant.query(api.users.current, {}))?.phoneVerified,
  ).toBe(false);
  expect(await shared()).toBeNull();
  const result = await tenant.mutation(api.users.confirmPhone, { phone });
  expect(result.phone).toBe(phone);
  const saved = (await tenant.query(api.users.current, {}))!;
  expect(result.expiresAt - saved.phoneVerifiedAt!).toBe(PHONE_PROOF_LIFETIME);
  expect(saved.phoneVerificationExpiresAt).toBe(result.expiresAt);
  expect(await shared()).toBe(phone);
});
it("refuses an unverified, different or missing auth phone, and a revoked session", async () => {
  const { t, signedIn, tenant, setAuthUser } = await fixture();
  // Same account with no live session: nothing server-side to read.
  await expect(
    t
      .withIdentity({ subject: signedIn.authUserId })
      .mutation(api.users.confirmPhone, { phone }),
  ).rejects.toThrow("not confirmed");
  for (const update of [
    { phoneNumberVerified: false },
    { phoneNumber: otherPhone, phoneNumberVerified: true },
    { phoneNumber: null, phoneNumberVerified: true },
  ]) {
    await setAuthUser(update);
    await expect(
      tenant.mutation(api.users.confirmPhone, { phone }),
    ).rejects.toThrow("not confirmed");
  }
  await setAuthUser({ phoneNumber: phone, phoneNumberVerified: true });
  await t.run((ctx) => revokeAuthSessions(ctx, signedIn));
  await expect(
    tenant.mutation(api.users.confirmPhone, { phone }),
  ).rejects.toThrow("not confirmed");
  await expect(t.mutation(api.users.confirmPhone, { phone })).rejects.toThrow(
    "sign in",
  );
  // A signed-in auth user with no app account yet.
  const stranger = await authUser(t, { email: "unknown@example.test" });
  await expect(
    stranger.as.mutation(api.users.confirmPhone, { phone }),
  ).rejects.toThrow("profile");
});
it("does not let a new number inherit contact permission on an old request", async () => {
  const { ids, tenant, setAuthUser, shared } = await fixture();
  await tenant.mutation(api.users.confirmPhone, { phone });
  await tenant.mutation(api.users.updateProfile, {
    userId: ids.user,
    phone: otherPhone,
  });
  expect(await shared()).toBeNull();
  // The auth account still holds the old number: the new one is not proven.
  await expect(
    tenant.mutation(api.users.confirmPhone, { phone: otherPhone }),
  ).rejects.toThrow("not confirmed");
  await setAuthUser({ phoneNumber: otherPhone, phoneNumberVerified: true });
  await tenant.mutation(api.users.confirmPhone, { phone: otherPhone });
  expect(await shared()).toBeNull();
  const profile = await tenant.query(api.users.current, {});
  expect(profile?.phone).toBe(otherPhone);
  expect(profile?.phoneVerified).toBe(true);
});
it("revokes existing consent; re-confirming does not restore an old request's permission", async () => {
  const { t, ids, tenant, shared } = await fixture();
  await tenant.mutation(api.users.confirmPhone, { phone });
  expect(await shared()).toBe(phone);
  await tenant.mutation(api.users.revokePhone, {});
  expect(await shared()).toBeNull();
  await tenant.mutation(api.users.confirmPhone, { phone });
  expect(await shared()).toBeNull();
  expect((await t.run((ctx) => ctx.db.get(ids.user)))?.phoneRevision).toBe(1);
});
it("expires proof reactively and stale expiry jobs cannot revoke refreshed proof", async () => {
  const { t, ids, tenant, shared } = await fixture();
  const first = await tenant.mutation(api.users.confirmPhone, { phone });
  vi.advanceTimersByTime(60000);
  const second = await tenant.mutation(api.users.confirmPhone, { phone });
  vi.setSystemTime(first.expiresAt);
  await t.mutation(internal.users.expirePhone, {
    userId: ids.user,
    expiresAt: first.expiresAt,
  });
  expect(await shared()).toBe(phone);
  vi.setSystemTime(second.expiresAt);
  expect(await shared()).toBeNull();
  await t.mutation(internal.users.expirePhone, {
    userId: ids.user,
    expiresAt: second.expiresAt,
  });
  expect((await t.run((ctx) => ctx.db.get(ids.user)))?.phoneVerified).toBe(
    false,
  );
});
it("hides phone on legacy, closed and platform-only requests and blocks profile escalation", async () => {
  const { t, ids, tenant, owner, shared } = await fixture();
  await tenant.mutation(api.users.confirmPhone, { phone });
  for (const patch of [
    { contactPhoneRevision: undefined },
    { contactPhoneRevision: 0, status: "closed" as const },
    { status: "open" as const, contactPreference: "platform" as const },
  ]) {
    await t.run((ctx) => ctx.db.patch(ids.request, patch));
    expect(await shared()).toBeNull();
  }
  await expect(
    owner.mutation(api.users.updateProfile, {
      userId: ids.user,
      phone: otherPhone,
    }),
  ).rejects.toThrow("Not authorized");
  await expect(
    tenant.mutation(api.users.updateProfile, {
      userId: ids.user,
      linkedinVerified: true,
    }),
  ).rejects.toThrow("provider connection");
  expect(
    await t.query(api.users.getPublicProfile, { userId: ids.user }),
  ).toBeNull();
  const publicProfile = await tenant.query(api.users.getPublicProfile, {
    userId: ids.user,
  });
  expect(publicProfile).not.toHaveProperty("phone");
  expect(publicProfile?.linkedinVerified).toBe(false);
});
it("preserves confirmation for unchanged formatted input and clears it on deletion", async () => {
  const { tenant, ids, shared } = await fixture();
  await tenant.mutation(api.users.confirmPhone, { phone });
  await tenant.mutation(api.users.updateProfile, {
    userId: ids.user,
    phone: "+1 (415) 555-2671",
    bio: "Updated biography",
  });
  expect(await shared()).toBe(phone);
  await tenant.mutation(api.users.updateProfile, {
    userId: ids.user,
    phone: "",
  });
  expect(await shared()).toBeNull();
});
it("rejects impossible stored proof windows", () => {
  const user = {
    phone,
    phoneVerified: true,
    phoneVerificationSource: "betterAuth",
    phoneVerificationMode: "test",
    phoneVerifiedAt: now,
    phoneVerificationExpiresAt: now + PHONE_PROOF_LIFETIME,
  };
  expect(phoneIsConfirmed(user)).toBe(true);
  expect(phoneIsConfirmed({ ...user, phoneVerifiedAt: now + 1 })).toBe(false);
  expect(
    phoneIsConfirmed({ ...user, phoneVerificationSource: undefined }),
  ).toBe(false);
  expect(phoneIsConfirmed({ ...user, offboardedAt: now })).toBe(false);
  expect(
    phoneIsConfirmed({
      ...user,
      phoneVerificationExpiresAt: now + PHONE_PROOF_LIFETIME + 1,
    }),
  ).toBe(false);
});

it("separates test confirmation from production mode", async () => {
  const { tenant, shared } = await fixture();
  await tenant.mutation(api.users.confirmPhone, { phone });
  expect(await shared()).toBe(phone);
  vi.stubEnv("AUTH_CONTACT_MODE", "prod");
  expect(await shared()).toBeNull();
  await tenant.mutation(api.users.confirmPhone, { phone });
  expect(await shared()).toBe(phone);
  vi.stubEnv("AUTH_CONTACT_MODE", "invalid");
  await expect(
    tenant.mutation(api.users.confirmPhone, { phone }),
  ).rejects.toThrow("not configured");
});
