/**
 * Better Auth rate limiting with production semantics. Better Auth reads NODE_ENV once,
 * when it loads, and outside development and test it has no localhost fallback: a
 * request without a trusted client IP lands in one shared bucket per path. So this
 * file sets NODE_ENV before anything loads Better Auth (the Convex modules below are
 * imported lazily by convex-test).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { proxiedAuthHeaders } from "../lib/auth-proxy";

const modules = import.meta.glob("../convex/**/*.ts");
const SITE = "https://globe.example.test";
const SECRET = "synthetic-proxy-secret-production-0123";
const SEND = "/email-otp/send-verification-otp";

(process.env as Record<string, string | undefined>).NODE_ENV = "production";
// Vitest sets TEST=true, which Better Auth also reads as test mode.
delete process.env.TEST;

beforeAll(() => {
  // A cloud deployment: no Resend key here, so sends fail after the limiter (logged).
  for (const [key, value] of Object.entries({
    NODE_ENV: "production",
    CONVEX_SITE_URL: "https://synthetic.convex.site",
    SITE_URL: SITE,
    BETTER_AUTH_SECRET: "synthetic-test-secret-0123456789-abcdefghij",
    AUTH_PROXY_SECRET: SECRET,
    RESEND_API_KEY: "",
    AUTH_EMAIL_MODE: "prod",
    AUTH_CONTACT_MODE: "prod",
  }))
    (process.env as Record<string, string | undefined>)[key] = value;
});
afterEach(() => vi.restoreAllMocks());

async function setup() {
  const { convexTest } = await import("convex-test");
  const { default: schema } = await import("../convex/schema");
  const { registerAuth } = await import("./helpers/auth");
  const t = convexTest(schema, modules);
  const component = registerAuth(t);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const send = (email: string, headers: Record<string, string>) =>
    t.fetch(`/api/auth${SEND}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: SITE, ...headers },
      body: JSON.stringify({ email, type: "sign-in" }),
    });
  const keys = async () =>
    (
      (await t.query(component.adapter.findMany, {
        model: "rateLimit",
        paginationOpts: { cursor: null, numItems: 100 },
      })) as { page: { key: string }[] }
    ).page.map((row) => row.key);
  return { send, keys };
}

const viaNext = (ip: string) =>
  Object.fromEntries(
    proxiedAuthHeaders(new Headers({ "x-real-ip": ip, "x-forwarded-for": "6.6.6.6" }), {
      AUTH_PROXY_SECRET: SECRET,
    }),
  );

describe("auth rate limits under NODE_ENV=production", () => {
  it("runs without Better Auth's test-mode localhost fallback", async () => {
    const env = await import("@better-auth/core/env");
    expect(env.isTest()).toBe(false);
    expect(env.isDevelopment()).toBe(false);
  });

  it("keys visitors from the Next route by their own IP, so one visitor cannot exhaust another's limit", async () => {
    const { send, keys } = await setup();
    for (let i = 0; i < 4; i++)
      expect((await send(`a${i}@example.test`, viaNext("203.0.113.9"))).status).toBe(
        i < 3 ? 200 : 429,
      );
    // A different visitor is unaffected by the first one's spent bucket.
    expect((await send("b@example.test", viaNext("203.0.113.10"))).status).toBe(200);
    const stored = await keys();
    expect(stored.some((key) => key.includes("203.0.113.9"))).toBe(true);
    expect(stored.some((key) => key.includes("203.0.113.10"))).toBe(true);
    // The visitor's own x-forwarded-for never becomes a key.
    expect(stored.some((key) => key.includes("6.6.6.6"))).toBe(false);
  });

  it("puts direct requests with forged IP headers into one shared bucket", async () => {
    const { send, keys } = await setup();
    const statuses = [];
    for (let i = 0; i < 4; i++)
      statuses.push(
        (
          await send(`d${i}@example.test`, {
            "x-forwarded-for": `192.0.2.${i + 1}`,
            "x-globe-client-ip": `192.0.2.${i + 50}`,
            "x-globe-auth-proxy": "guessed",
          })
        ).status,
      );
    expect(statuses).toEqual([200, 200, 200, 429]);
    const stored = await keys();
    expect(stored.every((key) => !key.includes("192.0.2."))).toBe(true);
    expect(stored.some((key) => key.startsWith("no-trusted-ip"))).toBe(true);
    // That shared bucket is separate from real visitors, who still get through.
    expect((await send("real@example.test", viaNext("198.51.100.4"))).status).toBe(200);
  });
});
