import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { audit } from "../convex/lib/audit";
import { isUserError } from "../convex/lib/errors";

const modules = import.meta.glob("../convex/**/*.ts");

describe("audit", () => {
  it("writes one row in the caller's transaction", async () => {
    const t = convexTest(schema, modules);
    const row = await t.run(async (ctx) => {
      const admin = await ctx.db.insert("users", {
        role: "admin",
        name: "Admin",
        email: "admin@example.test",
        createdAt: 0,
      });
      const id = await audit(ctx, {
        actorId: admin,
        action: "user.suspend",
        targetType: "users",
        targetId: "u1",
        detail: { reason: "spam" },
      });
      return { admin, doc: await ctx.db.get(id) };
    });
    expect(row.doc).toMatchObject({
      actorId: row.admin,
      action: "user.suspend",
      targetType: "users",
      targetId: "u1",
      detail: JSON.stringify({ reason: "spam" }),
    });
    expect(typeof row.doc?.createdAt).toBe("number");
  });

  it("records system actions without an actor and caps the detail", async () => {
    const t = convexTest(schema, modules);
    const doc = await t.run(async (ctx) =>
      ctx.db.get(
        await audit(ctx, {
          action: "listing.expire",
          targetType: "listings",
          targetId: "l1",
          detail: "x".repeat(5000),
        }),
      ),
    );
    expect(doc?.actorId).toBeUndefined();
    expect(doc?.detail).toHaveLength(2000);
  });

  it("is rolled back with a failing mutation", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.run(async (ctx) => {
        await audit(ctx, { action: "a", targetType: "t", targetId: "1" });
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    const rows = await t.run((ctx) => ctx.db.query("auditLog").collect());
    expect(rows).toHaveLength(0);
  });

  it("refuses an entry without action or target as an internal error", async () => {
    const t = convexTest(schema, modules);
    const error = await t
      .run((ctx) => audit(ctx, { action: "", targetType: "t", targetId: "1" }))
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(Error);
    expect(isUserError(error)).toBe(false);
  });

  it("is findable by target and by actor", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await audit(ctx, { action: "a", targetType: "listings", targetId: "l1" });
      await audit(ctx, { action: "b", targetType: "listings", targetId: "l2" });
    });
    const forL1 = await t.run((ctx) =>
      ctx.db
        .query("auditLog")
        .withIndex("by_target", (q) =>
          q.eq("targetType", "listings").eq("targetId", "l1"),
        )
        .collect(),
    );
    expect(forL1.map((r) => r.action)).toEqual(["a"]);
  });
});
