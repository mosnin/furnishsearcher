import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { notify } from "../convex/lib/notify";
import { MARK_ALL_BATCH, MAX_PAGE, UNREAD_CAP } from "../convex/notifications";
import { isUserError } from "../convex/lib/errors";
import {
  badgeLabel,
  notificationTone,
  relativeTime,
} from "../components/dashboard/notification-format";

const modules = import.meta.glob("../convex/**/*.ts");

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (authUserId: string, extra: object = {}) =>
      ctx.db.insert("users", {
        authUserId,
        role: "tenant",
        name: authUserId,
        email: `${authUserId}@example.test`,
        createdAt: 0,
        ...extra,
      });
    return {
      maya: await user("maya"),
      priya: await user("priya"),
      suspended: await user("suspended"),
    };
  });
  /** Inserts `count` notifications for a user, oldest first, 1ms apart. */
  const seed = (userId: Id<"users">, count: number, read = false, start = 1) =>
    t.run(async (ctx) => {
      const out: Id<"notifications">[] = [];
      for (let i = 0; i < count; i++)
        out.push(
          await ctx.db.insert("notifications", {
            userId,
            kind: "message",
            title: `Note ${start + i}`,
            read,
            createdAt: start + i,
          }),
        );
      return out;
    });
  return {
    t,
    ids,
    seed,
    maya: t.withIdentity({ subject: "maya" }),
    priya: t.withIdentity({ subject: "priya" }),
  };
}

const page = (numItems: number, cursor: string | null = null) => ({
  numItems,
  cursor,
});

describe("notifications", () => {
  it("lists only the caller's own rows, newest first", async () => {
    const { maya, priya, ids, seed } = await fixture();
    await seed(ids.maya, 3);
    await seed(ids.priya, 2, false, 100);
    const mine = await maya.query(api.notifications.list, {
      paginationOpts: page(10),
    });
    expect(mine.page.map((row) => row.title)).toEqual([
      "Note 3",
      "Note 2",
      "Note 1",
    ]);
    expect(mine.page.every((row) => row.userId === ids.maya)).toBe(true);
    const theirs = await priya.query(api.notifications.list, {
      paginationOpts: page(10),
    });
    expect(theirs.page.map((row) => row.title)).toEqual(["Note 101", "Note 100"]);
  });

  it("filters to unread rows and pages through them", async () => {
    const { maya, ids, seed } = await fixture();
    await seed(ids.maya, 3, true);
    await seed(ids.maya, 3, false, 10);
    const first = await maya.query(api.notifications.list, {
      paginationOpts: page(2),
      unreadOnly: true,
    });
    expect(first.page.map((row) => row.title)).toEqual(["Note 12", "Note 11"]);
    expect(first.isDone).toBe(false);
    const second = await maya.query(api.notifications.list, {
      paginationOpts: page(2, first.continueCursor),
      unreadOnly: true,
    });
    expect(second.page.map((row) => row.title)).toEqual(["Note 10"]);
    expect(second.isDone).toBe(true);
  });

  it("caps the page size whatever the client asks for", async () => {
    const { maya, ids, seed } = await fixture();
    await seed(ids.maya, MAX_PAGE + 5);
    const result = await maya.query(api.notifications.list, {
      paginationOpts: page(1000),
    });
    expect(result.page).toHaveLength(MAX_PAGE);
    expect(result.isDone).toBe(false);
  });

  it("answers empty for signed-out, unlinked and blocked callers", async () => {
    const { t, ids, seed } = await fixture();
    await seed(ids.suspended, 2);
    await t.run((ctx) => ctx.db.patch(ids.suspended, { suspendedAt: 1 }));
    for (const caller of [
      t,
      t.withIdentity({ subject: "nobody" }),
      t.withIdentity({ subject: "suspended" }),
    ]) {
      expect(
        (await caller.query(api.notifications.list, { paginationOpts: page(5) }))
          .page,
      ).toEqual([]);
      expect(await caller.query(api.notifications.unreadCount, {})).toBe(0);
    }
  });

  it("counts unread rows and stops at the cap", async () => {
    const { maya, ids, seed } = await fixture();
    await seed(ids.maya, 4, true);
    await seed(ids.maya, 3, false, 10);
    expect(await maya.query(api.notifications.unreadCount, {})).toBe(3);
    await seed(ids.maya, UNREAD_CAP + 20, false, 100);
    expect(await maya.query(api.notifications.unreadCount, {})).toBe(UNREAD_CAP);
  });

  it("marks one row read, only for its owner", async () => {
    const { t, maya, priya, ids, seed } = await fixture();
    const [id] = await seed(ids.maya, 1);
    const error = await priya
      .mutation(api.notifications.markRead, { id })
      .catch((e: unknown) => e);
    expect(isUserError(error)).toBe(true);
    expect(String((error as Error).message)).toContain(
      "This notification is no longer available.",
    );
    expect((await t.run((ctx) => ctx.db.get(id)))?.read).toBe(false);
    await expect(
      t.mutation(api.notifications.markRead, { id }),
    ).rejects.toThrow("Please sign in to continue.");
    await maya.mutation(api.notifications.markRead, { id });
    await maya.mutation(api.notifications.markRead, { id });
    expect((await t.run((ctx) => ctx.db.get(id)))?.read).toBe(true);
    expect(await maya.query(api.notifications.unreadCount, {})).toBe(0);
  });

  it("refuses a deleted row with the same message", async () => {
    const { t, maya, ids, seed } = await fixture();
    const [id] = await seed(ids.maya, 1);
    await t.run((ctx) => ctx.db.delete(id));
    await expect(
      maya.mutation(api.notifications.markRead, { id }),
    ).rejects.toThrow("This notification is no longer available.");
  });

  it("marks all read in bounded batches and leaves other users alone", async () => {
    const { t, maya, ids, seed } = await fixture();
    await seed(ids.maya, MARK_ALL_BATCH + 7);
    await seed(ids.priya, 3);
    const first = await maya.mutation(api.notifications.markAllRead, {});
    expect(first).toEqual({ marked: MARK_ALL_BATCH, more: true });
    const second = await maya.mutation(api.notifications.markAllRead, {});
    expect(second).toEqual({ marked: 7, more: false });
    expect(await maya.mutation(api.notifications.markAllRead, {})).toEqual({
      marked: 0,
      more: false,
    });
    expect(await maya.query(api.notifications.unreadCount, {})).toBe(0);
    const priyaUnread = await t.run((ctx) =>
      ctx.db
        .query("notifications")
        .withIndex("by_user_read_created", (q) =>
          q.eq("userId", ids.priya).eq("read", false),
        )
        .collect(),
    );
    expect(priyaUnread).toHaveLength(3);
    await expect(
      t.mutation(api.notifications.markAllRead, {}),
    ).rejects.toThrow("Please sign in to continue.");
  });

  it("reads rows written by notify(), including coalesced ones", async () => {
    const { t, maya, ids } = await fixture();
    const send = (title: string) =>
      t.run((ctx) =>
        notify(ctx, {
          userId: ids.maya,
          kind: "message",
          title,
          href: "/dashboard/messages?conv=c1",
          groupKey: "message:c1",
        }),
      );
    await send("Priya sent a message");
    await send("Priya sent 2 messages");
    const result = await maya.query(api.notifications.list, {
      paginationOpts: page(10),
    });
    expect(result.page).toHaveLength(1);
    expect(result.page[0]).toMatchObject({
      title: "Priya sent 2 messages",
      href: "/dashboard/messages?conv=c1",
      read: false,
    });
    expect(await maya.query(api.notifications.unreadCount, {})).toBe(1);
  });
});

describe("notification display helpers", () => {
  it("labels the badge and caps it at 99+", () => {
    expect(badgeLabel(0)).toBe("");
    expect(badgeLabel(7)).toBe("7");
    expect(badgeLabel(99)).toBe("99");
    expect(badgeLabel(100)).toBe("99+");
  });

  it("describes recent times plainly", () => {
    const now = Date.UTC(2026, 11, 18, 12, 0, 0);
    expect(relativeTime(now - 20_000, now)).toBe("Just now");
    expect(relativeTime(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(relativeTime(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(relativeTime(now - 26 * 3_600_000, now)).toBe("Yesterday");
    expect(relativeTime(now - 4 * 86_400_000, now)).toBe("4 days ago");
    expect(relativeTime(Date.UTC(2026, 9, 2, 12), now)).toMatch(/Oct 2/);
    // A clock slightly ahead of the server still reads "Just now".
    expect(relativeTime(now + 30_000, now)).toBe("Just now");
  });

  it("groups notification kinds into a small set of icons", () => {
    expect(notificationTone("message")).toBe("message");
    expect(notificationTone("booking_offer")).toBe("stay");
    expect(notificationTone("inquiry_accepted")).toBe("stay");
    expect(notificationTone("listing_approved")).toBe("listing");
    expect(notificationTone("review_published")).toBe("review");
    expect(notificationTone("support_reply")).toBe("support");
    expect(notificationTone("housing_match")).toBe("request");
    expect(notificationTone("anything_else")).toBe("general");
  });
});
