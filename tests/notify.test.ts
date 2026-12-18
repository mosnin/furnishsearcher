import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { notify, safeHref } from "../convex/lib/notify";
import type { Id } from "../convex/_generated/dataModel";

const modules = import.meta.glob("../convex/**/*.ts");

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (name: string, extra: object = {}) =>
      ctx.db.insert("users", {
        role: "tenant",
        name,
        email: `${name}@example.test`,
        createdAt: 0,
        ...extra,
      });
    return {
      active: await user("active"),
      suspended: await user("suspended", { suspendedAt: 1 }),
      offboarded: await user("offboarded", { offboardedAt: 1 }),
    };
  });
  const rows = (userId: Id<"users">) =>
    t.run((ctx) =>
      ctx.db
        .query("notifications")
        .withIndex("by_user_created", (q) => q.eq("userId", userId))
        .collect(),
    );
  return { t, ids, rows };
}

describe("notify", () => {
  it("inserts an unread notification", async () => {
    const { t, ids, rows } = await fixture();
    const id = await t.run((ctx) =>
      notify(ctx, {
        userId: ids.active,
        kind: "booking_offer",
        title: "  New offer  ",
        body: "The host sent you an offer.",
        href: "/dashboard/inquiries/abc",
      }),
    );
    expect(id).not.toBeNull();
    const [row] = await rows(ids.active);
    expect(row).toMatchObject({
      kind: "booking_offer",
      title: "New offer",
      body: "The host sent you an offer.",
      href: "/dashboard/inquiries/abc",
      read: false,
    });
  });

  it("skips blocked or missing recipients", async () => {
    const { t, ids, rows } = await fixture();
    for (const userId of [ids.suspended, ids.offboarded])
      expect(
        await t.run((ctx) => notify(ctx, { userId, kind: "k", title: "T" })),
      ).toBeNull();
    const gone = await t.run(async (ctx) => {
      const id = await ctx.db.insert("users", {
        role: "tenant",
        name: "gone",
        email: "gone@example.test",
        createdAt: 0,
      });
      await ctx.db.delete(id);
      return id;
    });
    expect(
      await t.run((ctx) => notify(ctx, { userId: gone, kind: "k", title: "T" })),
    ).toBeNull();
    expect(await rows(ids.suspended)).toHaveLength(0);
  });

  it("coalesces unread rows with the same group key", async () => {
    const { t, ids, rows } = await fixture();
    const send = (title: string) =>
      t.run((ctx) =>
        notify(ctx, {
          userId: ids.active,
          kind: "message",
          title,
          href: "/dashboard/messages?c=1",
          groupKey: "message:c1",
        }),
      );
    const first = await send("1 new message");
    const second = await send("2 new messages");
    expect(second).toBe(first);
    let list = await rows(ids.active);
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("2 new messages");
    // Once read, the next message starts a new notification.
    await t.run((ctx) => ctx.db.patch(first!, { read: true }));
    expect(await send("1 new message")).not.toBe(first);
    list = await rows(ids.active);
    expect(list).toHaveLength(2);
  });

  it("drops links that leave the app and caps text", async () => {
    const { t, ids, rows } = await fixture();
    await t.run((ctx) =>
      notify(ctx, {
        userId: ids.active,
        kind: "k",
        title: "t".repeat(500),
        body: "b".repeat(5000),
        href: "https://evil.example/x",
      }),
    );
    const [row] = await rows(ids.active);
    expect(row.href).toBeUndefined();
    expect(row.title).toHaveLength(200);
    expect(row.body).toHaveLength(1000);
  });

  it("accepts only same-site paths", () => {
    expect(safeHref("/dashboard")).toBe("/dashboard");
    expect(safeHref("//evil.example")).toBeUndefined();
    expect(safeHref("/\\evil.example")).toBeUndefined();
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref("/a\nb")).toBeUndefined();
    expect(safeHref(undefined)).toBeUndefined();
  });

  it("refuses an empty title as an internal error", async () => {
    const { t, ids } = await fixture();
    await expect(
      t.run((ctx) => notify(ctx, { userId: ids.active, kind: "k", title: "  " })),
    ).rejects.toThrow("notify needs a kind");
  });
});
