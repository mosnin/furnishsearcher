import { convexTest } from "convex-test";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { authUser, registerAuth } from "./helpers/auth";
import { revokeAuthSessions } from "../convex/lib/auth";
import { canonicalEmail, EMAIL_PROOF_LIFETIME } from "../lib/email-contact";
const modules = import.meta.glob("../convex/**/*.ts");
const now = Date.UTC(2026, 9, 24);
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubEnv("AUTH_EMAIL_MODE", "test");
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function fixture() {
  const t = convexTest(schema, modules);
  // The owner's sign-in email is verified in Better Auth; the app row's email is not proof.
  const signedIn = await authUser(t, { email: "Verified@Example.Test" });
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", {
      authUserId: signedIn.authUserId,
      name: "Owner",
      role: "landlord",
      email: "untrusted-profile@example.test",
      createdAt: now,
    });
    const tenant = await ctx.db.insert("users", {
      authUserId: "tenant",
      name: "Tenant",
      role: "tenant",
      email: "tenant@example.test",
      createdAt: now,
    });
    const listing = await ctx.db.insert("listings", {
      landlordId: owner,
      title: "Synthetic home",
      description: "Fixture",
      address: "Private street",
      city: "Austin",
      state: "TX",
      zip: "78701",
      price: 1900,
      bedrooms: 1,
      bathrooms: 1,
      propertyType: "House",
      amenities: [],
      photos: [],
      petFriendly: false,
      utilitiesIncluded: true,
      parkingIncluded: true,
      availableFrom: now,
      minStay: 1,
      status: "inactive",
      createdAt: now,
      views: 0,
    });
    const conv = await ctx.db.insert("conversations", {
      listingId: listing,
      tenantId: tenant,
      landlordId: owner,
      lastMessage: "Private preview",
      lastMessageAt: now,
      tenantRead: true,
      landlordRead: false,
    });
    const message = await ctx.db.insert("messages", {
      listingId: listing,
      senderId: tenant,
      receiverId: owner,
      conversationId: "legacy-key",
      conversationDocId: conv,
      content: "Private preview",
      read: false,
      createdAt: now,
      emailStatus: "pending",
    });
    return { owner, tenant, listing, conv, message };
  });
  // Same account, but without a live session: no server-side proof is possible.
  const owner = t.withIdentity({ subject: signedIn.authUserId });
  const verified = signedIn.as;
  const setAuthUser = (update: { email?: string; emailVerified?: boolean }) =>
    t.mutation(registerAuth(t).adapter.updateOne, {
      input: {
        model: "user",
        where: [{ field: "_id", value: signedIn.authUserId }],
        update,
      },
    });
  const details = () =>
    t.query(internal.messages.notificationDetails, { messageId: ids.message });
  return { t, ids, owner, verified, signedIn, setAuthUser, details };
}

it("accepts only one plain mailbox and rejects header injection", () => {
  expect(canonicalEmail(" Verified+Inbox@Example.Test ")).toBe(
    "verified+inbox@example.test",
  );
  for (const s of [
    "a@x.test\r\nBcc: victim@example.test",
    "Name <a@x.test>",
    "a@x.test,b@x.test",
    ".a@x.test",
    "a..b@x.test",
    "a.@x.test",
    "a@localhost",
    "a".repeat(65) + "@x.test",
  ])
    expect(() => canonicalEmail(s)).toThrow();
});
it("keeps legacy profile email and arbitrary client email outside notification authority", async () => {
  const { t, ids, owner, verified, setAuthUser, details } = await fixture();
  expect(await owner.query(api.emailContacts.settings, {})).toMatchObject({
    enabled: false,
    confirmed: false,
    email: null,
  });
  expect(await details()).toMatchObject({ suppressed: true, email: "" });
  // Without a live session the server cannot read a verified email.
  await expect(
    owner.mutation(api.emailContacts.setMessageEmails, { enabled: true }),
  ).rejects.toThrow("Confirm your account email");
  // An unverified sign-in email is not proof either.
  await setAuthUser({ emailVerified: false });
  await expect(
    verified.mutation(api.emailContacts.setMessageEmails, { enabled: true }),
  ).rejects.toThrow("Confirm your account email");
  await setAuthUser({ emailVerified: true });
  await verified.mutation(api.emailContacts.setMessageEmails, {
    enabled: true,
  });
  // A self-edited profile email changes nothing about the proven address.
  await t.run((ctx) =>
    ctx.db.patch(ids.owner, { email: "forged@example.test" }),
  );
  expect(await details()).toMatchObject({
    suppressed: false,
    email: "verified@example.test",
  });
  // A different signed-in account can only ever act on its own row.
  const stranger = await authUser(t, { email: "stranger@example.test" });
  await t.run((ctx) =>
    ctx.db.insert("users", {
      authUserId: stranger.authUserId,
      name: "Stranger",
      role: "tenant",
      email: "stranger@example.test",
      createdAt: now,
    }),
  );
  await stranger.as.mutation(api.emailContacts.setMessageEmails, {
    enabled: false,
  });
  expect(await details()).toMatchObject({
    suppressed: false,
    email: "verified@example.test",
  });
});
it("isolates settings, suppresses disabled and expired bindings, and fences old expiry jobs", async () => {
  const { t, ids, owner, verified, setAuthUser, details } = await fixture();
  await expect(t.query(api.emailContacts.settings, {})).rejects.toThrow(
    "sign in",
  );
  await verified.mutation(api.emailContacts.setMessageEmails, {
    enabled: true,
  });
  const tenant = t.withIdentity({ subject: "tenant" });
  await tenant.mutation(api.emailContacts.setMessageEmails, {
    enabled: false,
  });
  expect(await tenant.query(api.emailContacts.settings, {})).toMatchObject({
    email: null,
    enabled: false,
  });
  expect(await details()).toMatchObject({ suppressed: false });
  vi.setSystemTime(now + 10000);
  await setAuthUser({ email: "new@example.test" });
  await verified.mutation(api.emailContacts.setMessageEmails, {
    enabled: true,
  });
  vi.setSystemTime(now + EMAIL_PROOF_LIFETIME);
  await t.mutation(internal.emailContacts.expire, {
    userId: ids.owner,
    expiresAt: now + EMAIL_PROOF_LIFETIME,
  });
  expect(await details()).toMatchObject({
    suppressed: false,
    email: "new@example.test",
  });
  vi.setSystemTime(now + EMAIL_PROOF_LIFETIME + 10000);
  expect(await details()).toMatchObject({ suppressed: true });
  await t.mutation(internal.emailContacts.expire, {
    userId: ids.owner,
    expiresAt: now + EMAIL_PROOF_LIFETIME + 10000,
  });
  expect((await owner.query(api.emailContacts.settings, {})).confirmed).toBe(
    false,
  );
});
it("honors opt-out for pending and legacy jobs and refuses re-enabling from a revoked session", async () => {
  const { t, ids, owner, verified, signedIn, details } = await fixture();
  await verified.mutation(api.emailContacts.setMessageEmails, {
    enabled: true,
  });
  expect(
    await t.query(internal.messages.legacyNotificationConversation, {
      conversationId: ids.conv,
      email: "verified@example.test",
    }),
  ).toBe(ids.conv);
  expect(
    await t.query(internal.messages.legacyNotificationConversation, {
      conversationId: ids.conv,
      email: "untrusted-profile@example.test",
    }),
  ).toBeNull();
  await owner.mutation(api.emailContacts.setMessageEmails, {
    enabled: false,
  });
  expect(await details()).toMatchObject({ suppressed: true, email: "" });
  expect(
    await t.query(internal.messages.legacyNotificationConversation, {
      conversationId: ids.conv,
      email: "verified@example.test",
    }),
  ).toBeNull();
  // Once every session is revoked, the old token's identity proves nothing.
  await t.run((ctx) => revokeAuthSessions(ctx, { authUserId: signedIn.authUserId }));
  await expect(
    verified.mutation(api.emailContacts.setMessageEmails, { enabled: true }),
  ).rejects.toThrow("Confirm your account email");
  expect(await details()).toMatchObject({ suppressed: true });
  // A fresh sign-in can turn it back on.
  const again = await t.mutation(registerAuth(t).adapter.create, {
    input: {
      model: "session",
      data: {
        token: "fresh-session",
        userId: signedIn.authUserId,
        expiresAt: now + 3_600_000,
        createdAt: now,
        updatedAt: now,
      },
    },
  });
  await t
    .withIdentity({ subject: signedIn.authUserId, sessionId: again._id })
    .mutation(api.emailContacts.setMessageEmails, { enabled: true });
  expect(await details()).toMatchObject({ suppressed: false });
});
it("separates test confirmations from production mode", async () => {
  const { verified, details } = await fixture();
  await verified.mutation(api.emailContacts.setMessageEmails, {
    enabled: true,
  });
  vi.stubEnv("AUTH_EMAIL_MODE", "prod");
  expect(await details()).toMatchObject({ suppressed: true });
  await verified.mutation(api.emailContacts.setMessageEmails, {
    enabled: true,
  });
  expect(await details()).toMatchObject({ suppressed: false });
  vi.stubEnv("AUTH_EMAIL_MODE", "test");
  expect(await details()).toMatchObject({ suppressed: true });
});
it("still enforces block and participant guards after email confirmation", async () => {
  const { t, ids, owner, verified, details } = await fixture();
  await verified.mutation(api.emailContacts.setMessageEmails, {
    enabled: true,
  });
  await owner.mutation(api.messages.setBlocked, {
    conversationId: ids.conv,
    blocked: true,
  });
  expect(await details()).toMatchObject({ suppressed: true });
  await owner.mutation(api.messages.setBlocked, {
    conversationId: ids.conv,
    blocked: false,
  });
  await t.run((ctx) => ctx.db.patch(ids.message, { senderId: ids.owner }));
  expect(await details()).toBeNull();
});
