import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { authUser } from "./helpers/auth";

vi.mock("../convex/lib/globePreview", () => ({
  globePreview: true,
  previewPasswordOnly: true,
}));

const modules = import.meta.glob("../convex/**/*.ts");

describe("Getaway password-only preview", () => {
  it.each(["tenant", "landlord"] as const)(
    "keeps a fresh %s session bound to its Better Auth subject",
    async (role) => {
      const t = convexTest(schema, modules);
      const { as } = await authUser(t, {
        email: role + "@example.test",
        emailVerified: false,
      });
      const { status, user } = await as.mutation(api.users.ensureCurrent, {});
      expect(status).toBe("pending_type");
      const userId = user!._id;
      await expect(
        as.mutation(api.users.updateRole, { userId, role: "admin" }),
      ).rejects.toThrow();
      await as.mutation(api.users.updateRole, { userId, role });
      const again = await as.mutation(api.users.ensureCurrent, {});
      expect(again.user).toMatchObject({ _id: userId, role });
      expect(again.user?.accountTypePending).toBeFalsy();
      expect(await t.run((ctx) => ctx.db.query("users").collect())).toHaveLength(1);
    },
  );

  it.each(["tenant", "landlord", "admin"] as const)(
    "never links an unverified signup to an existing %s by email",
    async (role) => {
      const t = convexTest(schema, modules);
      const email = role + "@example.test";
      const originalId = await t.run((ctx) =>
        ctx.db.insert("users", {
          name: "Existing account",
          email,
          legacyVerifiedEmail: email,
          role,
          createdAt: Date.now(),
        }),
      );
      const { as } = await authUser(t, { email, emailVerified: false });
      await expect(as.mutation(api.users.ensureCurrent, {})).rejects.toThrow(
        "Confirm your email first",
      );
      expect(await as.query(api.users.current, {})).toBeNull();
      const accounts = await t.run((ctx) => ctx.db.query("users").collect());
      expect(accounts).toHaveLength(1);
      expect(accounts[0]).toMatchObject({ _id: originalId, role });
      expect(accounts[0].authUserId).toBeUndefined();
    },
  );
});
