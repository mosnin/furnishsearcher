import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "../convex/_generated/api";
import { revokeAuthSessions } from "../convex/lib/auth";
import schema from "../convex/schema";
import { authUser } from "./helpers/auth";

const modules = import.meta.glob("../convex/**/*.ts");
const page = { paginationOpts: { numItems: 10, cursor: null } };

async function member() {
  const t = convexTest(schema, modules);
  const { as } = await authUser(t, { email: "dual@example.test" });
  const id = (await as.mutation(api.users.ensureCurrent, {})).user!._id;
  return { t, as, id };
}

describe("travel and hosting under one Better Auth login", () => {
  it("finishes onboarding once and remembers the selected workspace without losing either capability", async () => {
    const { t, as, id } = await member();
    await as.mutation(api.users.setWorkspace, { mode: "tenant", enableBoth: true });
    for (const mode of ["tenant", "landlord", "tenant"] as const) {
      await as.mutation(api.users.setWorkspace, { mode });
      const result = await as.mutation(api.users.ensureCurrent, {});
      expect(result.status).toBe("ready");
      expect(result.user).toMatchObject({ _id: id, role: mode, activeMode: mode });
      expect((await as.query(api.users.current, {}))?.role).toBe(mode);
      expect((await as.query(api.ownerDirectory.list, page)).page).toHaveLength(0);
      expect(await as.query(api.travelerDashboard.account, {})).toBeDefined();
      expect(await t.query(api.users.getPublicProfile, { userId: id })).toBeNull();
    }
    expect(await t.run(ctx => ctx.db.query("users").collect())).toHaveLength(1);
    expect((await t.run(ctx => ctx.db.get(id)))?.role).toBe("landlord");
  });

  it.each(["tenant", "landlord"] as const)("allows an existing %s to opt into the other workspace", async role => {
    const { as, id } = await member();
    await as.mutation(api.users.updateRole, { userId: id, role });
    const mode = role === "tenant" ? "landlord" : "tenant";
    await expect(as.mutation(api.users.setWorkspace, { mode })).rejects.toThrow();
    await as.mutation(api.users.setWorkspace, { mode, enableBoth: true });
    expect(await as.query(api.users.current, {})).toMatchObject({ _id: id, role: mode });
    await expect(as.mutation(api.users.updateRole, { userId: id, role: "admin" })).rejects.toThrow();
    await expect(as.query(api.adminAccounts.list, page)).rejects.toThrow();
  });

  it("refuses staff, revoked sessions, suspended members and staff-managed roles", async () => {
    const { t, as, id } = await member();
    const enable = () => as.mutation(api.users.setWorkspace, { mode: "landlord", enableBoth: true });
    const admin = await t.run(ctx => ctx.db.insert("users", { role: "admin", name: "Staff", email: "staff@example.test", createdAt: 1 }));
    await t.run(ctx => ctx.db.patch(id, { role: "admin" }));
    await expect(enable()).rejects.toThrow("managed");
    await t.run(ctx => ctx.db.patch(id, { role: "tenant", accountTypeChangedBy: admin }));
    await expect(enable()).rejects.toThrow("managed");
    await t.run(ctx => ctx.db.patch(id, { suspendedAt: 1, accountTypeChangedBy: undefined }));
    await expect(enable()).rejects.toThrow("suspended");
    await t.run(async ctx => {
      await ctx.db.patch(id, { suspendedAt: undefined });
      await revokeAuthSessions(ctx, (await ctx.db.get(id))!);
    });
    await expect(enable()).rejects.toThrow("expired");
  });
});
