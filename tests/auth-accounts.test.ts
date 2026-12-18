import { convexTest, type TestConvex } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { authUser } from "./helpers/auth";
import * as referralModule from "../convex/referrals";

const modules = import.meta.glob("../convex/**/*.ts");
type T = TestConvex<typeof schema>;
const DAY = 86_400_000;

afterEach(() => vi.unstubAllEnvs());

const usersWithEmail = (t: T, email: string) =>
  t.run(async (ctx) =>
    (await ctx.db.query("users").collect()).filter((u) => u.email === email),
  );

describe("ensureCurrent: new accounts", () => {
  it("creates a pending-type tenant from the server-side auth user, and refuses an unverified email", async () => {
    const t = convexTest(schema, modules);
    const unverified = await authUser(t, {
      email: "unverified@example.test",
      emailVerified: false,
    });
    await expect(
      unverified.as.mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow("Confirm your email first");
    expect(await usersWithEmail(t, "unverified@example.test")).toEqual([]);

    const fresh = await authUser(t, {
      email: "New.Person@Example.test",
      name: "New Person",
    });
    const first = await fresh.as.mutation(api.users.ensureCurrent, {});
    expect(first.status).toBe("pending_type");
    expect(first.user).toMatchObject({
      name: "New Person",
      email: "new.person@example.test",
      role: "tenant",
      accountTypePending: true,
    });
    // Legacy and linking fields never leave the server.
    expect(first.user).not.toHaveProperty("legacyVerifiedEmail");
    // Idempotent: the second call returns the same row.
    const again = await fresh.as.mutation(api.users.ensureCurrent, {});
    expect(again.user?._id).toBe(first.user?._id);
    expect(await fresh.as.query(api.users.current, {})).toMatchObject({
      _id: first.user?._id,
    });
  });

  it("refuses a token without a live session, and a subject that is not the session's user", async () => {
    const t = convexTest(schema, modules);
    const real = await authUser(t, { email: "real@example.test" });
    const other = await authUser(t, { email: "other@example.test" });
    await expect(
      t
        .withIdentity({ subject: real.authUserId })
        .mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow("sign-in expired");
    await expect(
      t
        .withIdentity({ subject: real.authUserId, sessionId: other.sessionId })
        .mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow("sign-in expired");
    await expect(
      t.mutation(api.users.ensureCurrent, {}),
    ).rejects.toThrow("Please sign in");
  });

  it("never creates or links an admin from sign-in, whatever claims the token or profile carries", async () => {
    const t = convexTest(schema, modules);
    const google = await authUser(t, {
      email: "boss@example.test",
      name: "admin",
    });
    const forged = t.withIdentity({
      subject: google.authUserId,
      sessionId: google.sessionId,
      // Arbitrary provider or token claims are ignored.
      role: "admin",
      email: "someone-else@example.test",
      emailVerified: true,
      isAdmin: true,
    } as never);
    const { status, user } = await forged.mutation(api.users.ensureCurrent, {});
    expect(status).toBe("pending_type");
    expect(user).toMatchObject({ role: "tenant", email: "boss@example.test" });
    expect(
      (await t.run((ctx) => ctx.db.query("users").collect())).filter(
        (u) => u.role === "admin",
      ),
    ).toEqual([]);
  });
});

describe("signup referrals (self-only, 04-backend-audit M2)", () => {
  async function referrer(t: T) {
    const ref = await authUser(t, { email: "referrer@example.test" });
    const { user } = await ref.as.mutation(api.users.ensureCurrent, {});
    const code = await ref.as.mutation(api.referrals.getOrCreateCode, {
      userId: user!._id,
    });
    return { ...ref, userId: user!._id, code };
  }
  const signedUp = (t: T) =>
    t.run(async (ctx) =>
      (await ctx.db.query("referrals").collect()).filter(
        (r) => r.referredUserId !== undefined,
      ),
    );

  it("records the caller's own signup once, and has no entry point for another user", async () => {
    const t = convexTest(schema, modules);
    const ref = await referrer(t);
    // The only public referral writes take no other user's id.
    expect(Object.keys(referralModule).sort()).toEqual([
      "applySignupReferral",
      "getOrCreateCode",
      "getReferralStats",
      "markConverted",
    ]);
    const invited = await authUser(t, { email: "invited@example.test" });
    const { user } = await invited.as.mutation(api.users.ensureCurrent, {
      referralCode: ref.code.toLowerCase(),
    });
    // Repeats and a second code are ignored.
    await invited.as.mutation(api.users.ensureCurrent, {
      referralCode: ref.code,
    });
    const rows = await signedUp(t);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      referrerId: ref.userId,
      referredUserId: user!._id,
      status: "signed_up",
    });
  });

  it("ignores a self-referral, an unknown or malformed code, and an account older than the window", async () => {
    const t = convexTest(schema, modules);
    const ref = await referrer(t);
    await ref.as.mutation(api.users.ensureCurrent, { referralCode: ref.code });
    const other = await authUser(t, { email: "x@example.test" });
    await other.as.mutation(api.users.ensureCurrent, {
      referralCode: "NOPE123",
    });
    await other.as.mutation(api.users.ensureCurrent, {
      referralCode: "<script>",
    });
    const old = await authUser(t, { email: "old@example.test" });
    const { user } = await old.as.mutation(api.users.ensureCurrent, {});
    await t.run((ctx) =>
      ctx.db.patch(user!._id, { createdAt: Date.now() - 8 * DAY }),
    );
    await old.as.mutation(api.users.ensureCurrent, { referralCode: ref.code });
    expect(await signedUp(t)).toEqual([]);
  });

  it("ignores a code whose owner is suspended or offboarded", async () => {
    const t = convexTest(schema, modules);
    const ref = await referrer(t);
    await t.run((ctx) => ctx.db.patch(ref.userId, { suspendedAt: Date.now() }));
    const invited = await authUser(t, { email: "invited@example.test" });
    await invited.as.mutation(api.users.ensureCurrent, {
      referralCode: ref.code,
    });
    expect(await signedUp(t)).toEqual([]);
  });
});
