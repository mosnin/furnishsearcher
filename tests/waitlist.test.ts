import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { TURNSTILE_REQUIRED } from "../convex/lib/turnstile";

const modules = import.meta.glob("../convex/**/*.ts");
const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
const start = Date.UTC(2027, 0, 4, 9, 0, 0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(start);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("EMAIL_FROM", "Getaway <hello@example.test>");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  send.mockResolvedValue({ data: { id: "email" }, error: null });
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  send.mockReset();
});

const rows = (t: ReturnType<typeof convexTest>) =>
  t.run((ctx) => ctx.db.query("waitlist").collect());

describe("waitlist.join", () => {
  it("accepts without a token when Turnstile is not configured", async () => {
    const t = convexTest(schema, modules);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(
      await t.action(api.waitlist.join, {
        email: " Ada@Example.test ",
        name: "Ada",
        role: "guest",
      }),
    ).toEqual({ position: 1, total: 1 });
    expect(fetch).not.toHaveBeenCalled();
    expect(await rows(t)).toMatchObject([
      { email: "ada@example.test", name: "Ada", role: "guest", status: "waiting" },
    ]);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({
      to: "ada@example.test",
      subject: "You are on the Getaway waitlist",
    });
    expect(send.mock.calls[0][0].html).toContain("number 1 on the waitlist");
  });

  it("answers a repeat join like a new one and keeps one row", async () => {
    const t = convexTest(schema, modules);
    await t.action(api.waitlist.join, { email: "ada@example.test" });
    vi.advanceTimersByTime(1000);
    await t.action(api.waitlist.join, { email: "ben@example.test" });
    vi.advanceTimersByTime(1000);
    // Ada is first, but the answer is the back of the line, like a new sign-up.
    expect(await t.action(api.waitlist.join, { email: "ADA@example.test" })).toEqual({
      position: 2,
      total: 2,
    });
    expect(await rows(t)).toHaveLength(2);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const again = send.mock.calls.map((c) => c[0]).find((m) => m.subject.includes("already"));
    expect(again).toMatchObject({ to: "ada@example.test" });
    expect(again.html).toContain("still number 1");
  });

  it("requires a verified token when TURNSTILE_SECRET_KEY is set", async () => {
    const t = convexTest(schema, modules);
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-test");
    const fetch = vi.fn(async () =>
      new Response(JSON.stringify({ success: false }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetch);
    await expect(t.action(api.waitlist.join, { email: "a@example.test" })).rejects.toThrow(
      TURNSTILE_REQUIRED,
    );
    expect(fetch).not.toHaveBeenCalled();
    await expect(
      t.action(api.waitlist.join, { email: "a@example.test", turnstileToken: "bad" }),
    ).rejects.toThrow(TURNSTILE_REQUIRED);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(String(init.body)).toContain("secret=secret-test");
    expect(String(init.body)).toContain("response=bad");
    expect(await rows(t)).toEqual([]);

    fetch.mockImplementation(async () =>
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    expect(
      await t.action(api.waitlist.join, { email: "a@example.test", turnstileToken: "good" }),
    ).toEqual({ position: 1, total: 1 });
    // A provider outage fails closed.
    fetch.mockImplementation(async () => {
      throw new Error("network");
    });
    await expect(
      t.action(api.waitlist.join, { email: "b@example.test", turnstileToken: "good" }),
    ).rejects.toThrow(TURNSTILE_REQUIRED);
  });

  it("validates input and limits repeats of one address", async () => {
    const t = convexTest(schema, modules);
    await expect(t.action(api.waitlist.join, { email: "nope" })).rejects.toThrow(
      "Enter a valid email address.",
    );
    await expect(
      t.action(api.waitlist.join, { email: "a@example.test", name: "x".repeat(101) }),
    ).rejects.toThrow("at most 100");
    for (let i = 0; i < 3; i++) await t.action(api.waitlist.join, { email: "c@example.test" });
    await expect(t.action(api.waitlist.join, { email: "c@example.test" })).rejects.toThrow(
      "several times today",
    );
  });
});
