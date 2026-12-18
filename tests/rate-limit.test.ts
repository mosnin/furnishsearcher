import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { internal } from "../convex/_generated/api";
import { isUserError } from "../convex/lib/errors";
import {
  MAX_RATE_LIMIT_WINDOW_MS,
  RATE_LIMITED,
  rateLimit,
} from "../convex/lib/rateLimit";

const modules = import.meta.glob("../convex/**/*.ts");
const HOUR = 3_600_000;
const start = Date.UTC(2027, 0, 1, 10, 0, 0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(start);
});
afterEach(() => vi.useRealTimers());

async function attempt(promise: Promise<unknown>) {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error;
  }
}

describe("rateLimit", () => {
  it("allows max events per window, then refuses with a user error", async () => {
    const t = convexTest(schema, modules);
    const hit = () =>
      t.run((ctx) => rateLimit(ctx, "msg:u1", { max: 3, windowMs: HOUR }));
    for (let i = 0; i < 3; i++) expect(await attempt(hit())).toBe("ok");
    const refused = await attempt(hit());
    expect(isUserError(refused)).toBe(true);
    expect((refused as Error).message).toBe(RATE_LIMITED);
    // A refused call does not count further.
    const row = await t.run((ctx) =>
      ctx.db
        .query("rateLimits")
        .withIndex("by_key", (q) => q.eq("key", "msg:u1"))
        .unique(),
    );
    expect(row?.count).toBe(3);
  });

  it("starts a fresh count in the next window", async () => {
    const t = convexTest(schema, modules);
    const hit = () =>
      t.run((ctx) => rateLimit(ctx, "msg:u1", { max: 1, windowMs: HOUR }));
    expect(await attempt(hit())).toBe("ok");
    expect(isUserError(await attempt(hit()))).toBe(true);
    vi.setSystemTime(start + HOUR);
    expect(await attempt(hit())).toBe("ok");
    const rows = await t.run((ctx) => ctx.db.query("rateLimits").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ windowStart: start + HOUR, count: 1 });
  });

  it("keeps keys independent and uses a custom message", async () => {
    const t = convexTest(schema, modules);
    const options = { max: 1, windowMs: HOUR, message: "Daily inquiry limit reached." };
    expect(
      await attempt(t.run((ctx) => rateLimit(ctx, "inquiry:a", options))),
    ).toBe("ok");
    expect(
      await attempt(t.run((ctx) => rateLimit(ctx, "inquiry:b", options))),
    ).toBe("ok");
    const refused = await attempt(
      t.run((ctx) => rateLimit(ctx, "inquiry:a", options)),
    );
    expect((refused as Error).message).toBe("Daily inquiry limit reached.");
  });

  it("rejects bad arguments as an internal error", async () => {
    const t = convexTest(schema, modules);
    for (const options of [
      { max: 0, windowMs: HOUR },
      { max: 1.5, windowMs: HOUR },
      { max: 1, windowMs: 10 },
      { max: 1, windowMs: MAX_RATE_LIMIT_WINDOW_MS + 1 },
    ]) {
      const error = await attempt(
        t.run((ctx) => rateLimit(ctx, "k", options)),
      );
      expect(error).toBeInstanceOf(Error);
      expect(isUserError(error)).toBe(false);
    }
    const empty = await attempt(
      t.run((ctx) => rateLimit(ctx, "", { max: 1, windowMs: HOUR })),
    );
    expect(isUserError(empty)).toBe(false);
  });
});

describe("maintenance.pruneRateLimits", () => {
  it("deletes only windows older than two days", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("rateLimits", {
        key: "old",
        windowStart: start - 3 * MAX_RATE_LIMIT_WINDOW_MS,
        count: 4,
      });
      await ctx.db.insert("rateLimits", {
        key: "recent",
        windowStart: start - MAX_RATE_LIMIT_WINDOW_MS,
        count: 2,
      });
    });
    expect(await t.mutation(internal.maintenance.pruneRateLimits, {})).toBe(1);
    const keys = await t.run(async (ctx) =>
      (await ctx.db.query("rateLimits").collect()).map((r) => r.key),
    );
    expect(keys).toEqual(["recent"]);
  });
});
