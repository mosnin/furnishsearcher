import { convexTest } from "convex-test";
import { createFunctionHandle } from "convex/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, components, internal } from "../convex/_generated/api";
import { authEmailRoute, renderAuthEmail } from "../convex/lib/authEmail";
import { registerAuth, readAuthUser } from "./helpers/auth";
import {
  CLIENT_IP_HEADER,
  PROXY_SECRET_HEADER,
  proxiedAuthHeaders,
} from "../lib/auth-proxy";
import { CODE_SENDS_PER_WINDOW } from "../convex/authThrottle";
import { captchaHeaders } from "../components/turnstile";

const modules = import.meta.glob("../convex/**/*.ts");
const SITE = "http://localhost:3000";
const PROXY_SECRET = "synthetic-proxy-secret-0123456789";

/** A local backend with dev code capture: the only setup that stores codes. */
function localEnv(extra: Record<string, string> = {}) {
  for (const [key, value] of Object.entries({
    CONVEX_SITE_URL: "http://127.0.0.1:3211",
    SITE_URL: SITE,
    BETTER_AUTH_SECRET: "synthetic-test-secret-0123456789-abcdefghij",
    AUTH_DEV_CODE_CAPTURE: "1",
    RESEND_API_KEY: "",
    AUTH_CONTACT_MODE: "test",
    AUTH_EMAIL_MODE: "test",
    NODE_ENV: "test",
    AUTH_PROXY_SECRET: PROXY_SECRET,
    ...extra,
  }))
    vi.stubEnv(key, value);
}

beforeEach(() => localEnv());
afterEach(() => vi.unstubAllEnvs());

function setup() {
  const t = convexTest(schema, modules);
  registerAuth(t);
  return t;
}

let client = 0;
// Rate limits are per client IP and path; each request here acts as its own client
// unless a test passes the same address on purpose. Requests arrive the way the Next
// `/api/auth` route forwards them: the visitor IP vouched for by the proxy secret.
const post = (
  t: ReturnType<typeof setup>,
  path: string,
  body: unknown,
  ip = `198.51.100.${++client % 250}`,
  extraHeaders: Record<string, string> = {},
) =>
  t.fetch(`/api/auth${path}`, {
    method: "POST",
    headers: {
      ...Object.fromEntries(
        proxiedAuthHeaders(new Headers({ "x-real-ip": ip }), {
          AUTH_PROXY_SECRET: PROXY_SECRET,
        }),
      ),
      "content-type": "application/json",
      origin: SITE,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });

/** A request sent straight to `.convex.site`, with whatever headers the caller chose. */
const direct = (
  t: ReturnType<typeof setup>,
  path: string,
  body: unknown,
  headers: Record<string, string>,
) =>
  t.fetch(`/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: SITE, ...headers },
    body: JSON.stringify(body),
  });

async function sendCode(t: ReturnType<typeof setup>, email: string) {
  const response = await post(t, "/email-otp/send-verification-otp", {
    email,
    type: "sign-in",
  });
  expect(response.status).toBe(200);
  const captured = await t.query(internal.authDevCodes.latest, { email });
  expect(captured?.code).toMatch(/^\d{6}$/);
  return captured!.code;
}

async function signInByCode(t: ReturnType<typeof setup>, email: string) {
  const otp = await sendCode(t, email);
  const response = await post(t, "/sign-in/email-otp", { email, otp });
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    token: string;
    user: { id: string; email: string; emailVerified: boolean };
  };
  const c = registerAuth(t);
  const sessions = (await t.query(c.adapter.findMany, {
    model: "session",
    where: [{ field: "userId", value: body.user.id }],
    paginationOpts: { cursor: null, numItems: 10 },
  })) as { page: { _id: string }[] };
  return {
    ...body,
    cookie: response.headers.get("set-cookie") ?? "",
    as: t.withIdentity({
      subject: body.user.id,
      sessionId: sessions.page.at(-1)!._id,
    }),
  };
}

describe("email code sign-in over the real Better Auth routes", () => {
  it("signs up by code; the auth trigger creates no app row until ensureCurrent", async () => {
    const t = setup();
    const result = await signInByCode(t, "Traveler@Example.test");
    expect(result.user).toMatchObject({
      email: "traveler@example.test",
      emailVerified: true,
    });
    expect(result.cookie).toContain("better-auth.session_token");
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toEqual([]);
    const { status, user } = await result.as.mutation(
      api.users.ensureCurrent,
      {},
    );
    expect(status).toBe("pending_type");
    expect(user?.email).toBe("traveler@example.test");
    // The code is single use.
    const otp = (await t.query(internal.authDevCodes.latest, {
      email: "traveler@example.test",
    }))!.code;
    const replay = await post(t, "/sign-in/email-otp", {
      email: "traveler@example.test",
      otp,
    });
    expect(replay.status).toBeGreaterThanOrEqual(400);
  });

  it("rejects a wrong code and locks the code after too many attempts", async () => {
    const t = setup();
    const otp = await sendCode(t, "guess@example.test");
    const wrong = otp === "000000" ? "111111" : "000000";
    const first = await post(t, "/sign-in/email-otp", {
      email: "guess@example.test",
      otp: wrong,
    });
    expect(first.status).toBe(400);
    expect(((await first.json()) as { code: string }).code).toBe("INVALID_OTP");
    for (let i = 0; i < 5; i++)
      await post(t, "/sign-in/email-otp", {
        email: "guess@example.test",
        otp: wrong,
      });
    // Even the right code no longer works once the attempts are used up.
    const locked = await post(t, "/sign-in/email-otp", {
      email: "guess@example.test",
      otp,
    });
    expect(locked.status).toBeGreaterThanOrEqual(400);
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toEqual([]);
  });

  it("refuses an expired code", async () => {
    const t = setup();
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const otp = await sendCode(t, "late@example.test");
      vi.setSystemTime(Date.now() + 11 * 60 * 1000);
      const response = await post(t, "/sign-in/email-otp", {
        email: "late@example.test",
        otp,
      });
      expect(response.status).toBe(400);
      expect(((await response.json()) as { code: string }).code).toBe(
        "OTP_EXPIRED",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not open a new session for a suspended or offboarded account", async () => {
    const t = setup();
    for (const [email, block] of [
      ["held@example.test", { suspendedAt: Date.now() }],
      ["gone@example.test", { offboardedAt: Date.now() }],
    ] as const) {
      const first = await signInByCode(t, email);
      const { user } = await first.as.mutation(api.users.ensureCurrent, {});
      await t.run((ctx) => ctx.db.patch(user!._id, block));
      const otp = await sendCode(t, email);
      const response = await post(t, "/sign-in/email-otp", { email, otp });
      expect(response.status).toBe(403);
      expect(((await response.json()) as { message: string }).message).toMatch(
        /not available/,
      );
    }
  });

  it("stores and prints nothing on a cloud deployment without Resend (the error is only logged)", async () => {
    const t = setup();
    localEnv({ CONVEX_SITE_URL: "https://synthetic.convex.site" });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      // Better Auth answers the same way whether or not mail went out, so the
      // response never reveals whether an account exists.
      const response = await post(t, "/email-otp/send-verification-otp", {
        email: "cloud@example.test",
        type: "sign-in",
      });
      expect(response.status).toBe(200);
      expect(
        await t.run((ctx) => ctx.db.query("devAuthCodes").collect()),
      ).toEqual([]);
      expect(log.mock.calls.flat().join(" ")).not.toMatch(/\d{6}/);
      expect(
        error.mock.calls.flat().map(String).join(" "),
      ).toContain("Email sign-in is not available right now");
    } finally {
      log.mockRestore();
      error.mockRestore();
    }
  });

  it("rate limits repeated code requests from one client", async () => {
    const t = setup();
    const statuses = [];
    for (let i = 0; i < 6; i++)
      statuses.push(
        (
          await post(
            t,
            "/email-otp/send-verification-otp",
            { email: `burst${i}@example.test`, type: "sign-in" },
            "203.0.113.7",
          )
        ).status,
      );
    expect(statuses).toContain(429);
    expect(statuses[0]).toBe(200);
  });

  it("sends a code whenever the password form moves to its code step", async () => {
    const t = setup();
    const email = "pw@example.test";
    const latest = () => t.query(internal.authDevCodes.latest, { email });
    const signUp = await post(t, "/sign-up/email", {
      email,
      password: "correct horse battery",
      name: "",
    });
    expect(signUp.status).toBe(200);
    const first = await latest();
    expect(first).toMatchObject({ type: "email-verification" });
    // Password sign-in before confirming: refused, and a fresh code goes out.
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("devAuthCodes").collect())
        await ctx.db.delete(row._id);
    });
    const signIn = await post(t, "/sign-in/email", {
      email,
      password: "correct horse battery",
    });
    expect(signIn.status).toBe(403);
    expect(((await signIn.json()) as { code: string }).code).toBe(
      "EMAIL_NOT_VERIFIED",
    );
    const resent = await latest();
    expect(resent).toMatchObject({ type: "email-verification" });
    // A wrong password sends nothing.
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("devAuthCodes").collect())
        await ctx.db.delete(row._id);
    });
    expect(
      (await post(t, "/sign-in/email", { email, password: "wrong password!!" }))
        .status,
    ).toBe(401);
    expect(await latest()).toBeNull();
    // Signing up again with the same address gets the same answer and a code too.
    const again = await post(t, "/sign-up/email", {
      email,
      password: "another long password",
      name: "",
    });
    expect(again.status).toBe(200);
    const code = await latest();
    expect(code).toMatchObject({ type: "email-verification" });
    const verified = await post(t, "/email-otp/verify-email", {
      email,
      otp: code!.code,
    });
    expect(verified.status).toBe(200);
    expect(verified.headers.get("set-cookie")).toContain(
      "better-auth.session_token",
    );
  });

  it("sends a code to an existing code-only account when someone signs up with its email", async () => {
    const t = setup();
    await signInByCode(t, "member@example.test");
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("devAuthCodes").collect())
        await ctx.db.delete(row._id);
    });
    const response = await post(t, "/sign-up/email", {
      email: "member@example.test",
      password: "a long new password",
      name: "",
    });
    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { token: string | null }).token,
    ).toBeNull();
    expect(
      await t.query(internal.authDevCodes.latest, {
        email: "member@example.test",
      }),
    ).toMatchObject({ type: "email-verification" });
  });

  it("with Turnstile on, the signed-in code send (change email, message emails) passes with the token the UI now sends", async () => {
    const t = setup();
    const member = await signInByCode(t, "change@example.test");
    localEnv({ TURNSTILE_SECRET_KEY: "synthetic-turnstile-secret" });
    const realFetch = globalThis.fetch;
    const verify = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) =>
        String(input).startsWith("https://challenges.cloudflare.com/")
          ? Response.json({ success: true })
          : realFetch(input as RequestInfo, init),
      );
    try {
      const body = { email: "change@example.test", type: "email-verification" };
      const cookie = { cookie: member.cookie.split(";")[0] };
      // What the security page sent before: refused by the captcha plugin.
      const bare = await post(t, "/email-otp/send-verification-otp", body, undefined, cookie);
      expect(bare.status).toBe(400);
      expect(((await bare.json()) as { code: string }).code).toBe("MISSING_RESPONSE");
      // What ChangeEmail and MessageEmailSettings send now.
      const { headers } = captchaHeaders("turnstile-token", true) as {
        headers: Record<string, string>;
      };
      const sent = await post(t, "/email-otp/send-verification-otp", body, undefined, {
        ...cookie,
        ...headers,
      });
      expect(sent.status).toBe(200);
      expect(verify.mock.calls.some(([url]) => String(url).includes("turnstile"))).toBe(
        true,
      );
      expect(
        await t.query(internal.authDevCodes.latest, { email: "change@example.test" }),
      ).toMatchObject({ type: "email-verification" });
    } finally {
      verify.mockRestore();
    }
  });

  it("ignores a caller-chosen IP on direct requests, so rotating it does not reset the limit", async () => {
    const t = setup();
    const statuses = [];
    for (let i = 0; i < 6; i++)
      statuses.push(
        (
          await direct(
            t,
            "/email-otp/send-verification-otp",
            { email: `rotate${i}@example.test`, type: "sign-in" },
            // A fresh forwarded address and a forged proxy IP header every time,
            // with a wrong secret on half of them.
            {
              "x-forwarded-for": `192.0.2.${i + 1}`,
              [CLIENT_IP_HEADER]: `192.0.2.${i + 101}`,
              ...(i % 2 ? { [PROXY_SECRET_HEADER]: "guessed-secret" } : {}),
            },
          )
        ).status,
      );
    expect(statuses[0]).toBe(200);
    expect(statuses).toContain(429);
    // Visitors that come through the Next route keep their own buckets.
    for (let i = 0; i < 6; i++)
      expect(
        (
          await post(t, "/email-otp/send-verification-otp", {
            email: `visitor${i}@example.test`,
            type: "sign-in",
          })
        ).status,
      ).toBe(200);
  });

  it("caps code emails per address across many IPs, without telling the caller", async () => {
    const t = setup();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const email = "inbox@example.test";
      const codes = [];
      for (let i = 0; i < CODE_SENDS_PER_WINDOW; i++) codes.push(await sendCode(t, email));
      const before = await t.query(internal.authDevCodes.latest, { email });
      const extra = await post(t, "/email-otp/send-verification-otp", {
        email,
        type: "sign-in",
      });
      // Same answer as a delivered code, but no email and no new code.
      expect(extra.status).toBe(200);
      expect(await t.query(internal.authDevCodes.latest, { email })).toEqual(before);
      expect(error.mock.calls.flat().map(String).join(" ")).toContain(
        "Too many codes",
      );
      // Another address is unaffected, and the window reopens after an hour.
      await sendCode(t, "other-inbox@example.test");
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + 61 * 60 * 1000);
      await sendCode(t, email);
    } finally {
      vi.useRealTimers();
      error.mockRestore();
    }
  });

  it("prints the code to the local backend log only when capture is off", async () => {
    const t = setup();
    localEnv({ AUTH_DEV_CODE_CAPTURE: "" });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      const response = await post(t, "/email-otp/send-verification-otp", {
        email: "dev@example.test",
        type: "sign-in",
      });
      expect(response.status).toBe(200);
      expect(log.mock.calls.flat().join(" ")).toMatch(
        /\[auth\] sign-in code for dev@example\.test: \d{6}/,
      );
      expect(
        await t.run((ctx) => ctx.db.query("devAuthCodes").collect()),
      ).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });
});

describe("auth email routing (risk R6)", () => {
  const local = {
    NODE_ENV: "development",
    CONVEX_SITE_URL: "http://127.0.0.1:3211",
  };
  it("uses Resend whenever it is configured, and captures or logs only on a local backend", () => {
    expect(
      authEmailRoute({
        ...local,
        RESEND_API_KEY: "re_x",
        AUTH_EMAIL_FROM: "Getaway <a@b.test>",
      }),
    ).toBe("resend");
    // A key without a sender cannot send.
    expect(authEmailRoute({ ...local, RESEND_API_KEY: "re_x" })).toBe(
      "console",
    );
    expect(authEmailRoute({ ...local, AUTH_DEV_CODE_CAPTURE: "1" })).toBe(
      "capture",
    );
    expect(authEmailRoute(local)).toBe("console");
    for (const env of [
      { ...local, NODE_ENV: "production", AUTH_DEV_CODE_CAPTURE: "1" },
      { ...local, CONVEX_SITE_URL: "https://x.convex.site", AUTH_DEV_CODE_CAPTURE: "1" },
      { ...local, CONVEX_SITE_URL: "http://10.0.0.2:3211", AUTH_DEV_CODE_CAPTURE: "1" },
      { ...local, CONVEX_SITE_URL: "http://user:pw@127.0.0.1:3211" },
      { ...local, CONVEX_SITE_URL: "" },
    ])
      expect(authEmailRoute(env)).toBe("unavailable");
  });

  it("dev code capture refuses unless every guard holds", async () => {
    const t = setup();
    const capture = () =>
      t.mutation(internal.authDevCodes.capture, {
        email: "a@example.test",
        code: "123456",
        type: "sign-in",
      });
    for (const env of <Record<string, string>[]>[
      { AUTH_DEV_CODE_CAPTURE: "" },
      { CONVEX_SITE_URL: "https://synthetic.convex.site" },
      { NODE_ENV: "production" },
      { RESEND_API_KEY: "re_x", AUTH_EMAIL_FROM: "a@b.test" },
    ]) {
      localEnv(env);
      await expect(capture()).rejects.toThrow("local backend");
      expect(
        await t.query(internal.authDevCodes.latest, { email: "a@example.test" }),
      ).toBeNull();
    }
    localEnv();
    await capture();
    expect(
      await t.query(internal.authDevCodes.latest, { email: "A@example.test" }),
    ).toEqual({ code: "123456", type: "sign-in" });
  });

  it("renders the code email in Getaway's style, escaping the content", () => {
    const mail = renderAuthEmail({
      kind: "otp",
      email: "a@example.test",
      otp: "123456",
      type: "sign-in",
    });
    expect(mail.subject).toBe("Your Getaway sign-in code");
    expect(mail.text).toContain("123456");
    expect(mail.html).toContain("border-radius:24px");
    const link = renderAuthEmail({
      kind: "delete-account",
      email: "a@example.test",
      url: 'https://example.test/x?"><script>',
    });
    expect(link.html).not.toContain("<script>");
  });
});

describe("auth user triggers", () => {
  async function linked(t: ReturnType<typeof setup>, email: string) {
    const result = await signInByCode(t, email);
    const { user } = await result.as.mutation(api.users.ensureCurrent, {});
    await t.run((ctx) =>
      ctx.db.patch(user!._id, {
        notificationEmail: email,
        notificationEmailMode: "test",
        notificationEmailVerifiedAt: Date.now(),
        notificationEmailExpiresAt: Date.now() + 86_400_000,
        messageEmailsEnabled: true,
        phone: "+12025550123",
        phoneVerified: true,
        phoneVerificationSource: "betterAuth",
        phoneVerificationMode: "test",
        phoneVerifiedAt: Date.now(),
        phoneVerificationExpiresAt: Date.now() + 86_400_000,
      }),
    );
    return { ...result, userId: user!._id };
  }
  // Updates the auth user the way the Better Auth adapter does, firing onUpdate.
  const updateAuthUser = (
    t: ReturnType<typeof setup>,
    authUserId: string,
    update: Record<string, unknown>,
  ) =>
    t.action(async (ctx) => {
      await ctx.runMutation(components.betterAuth.adapter.updateOne, {
        input: {
          model: "user",
          where: [{ field: "_id", value: authUserId }],
          update: { ...update, updatedAt: Date.now() },
        },
        onUpdateHandle: await createFunctionHandle(internal.auth.onUpdate),
      });
    });

  it("an email change revokes the message-email proof and updates the account email", async () => {
    const t = setup();
    const a = await linked(t, "first@example.test");
    await updateAuthUser(t, a.user.id, {
      email: "second@example.test",
      emailVerified: true,
    });
    const row = (await t.run((ctx) => ctx.db.get(a.userId)))!;
    expect(row).toMatchObject({
      email: "second@example.test",
      messageEmailsEnabled: false,
      // The phone proof is unrelated and stays.
      phoneVerified: true,
    });
    expect(row.notificationEmail).toBeUndefined();
    expect((await readAuthUser(t, a.user.id))?.email).toBe(
      "second@example.test",
    );
  });

  it("a phone change revokes only the proof this provider issued; a name change syncs", async () => {
    const t = setup();
    const a = await linked(t, "phone@example.test");
    await updateAuthUser(t, a.user.id, {
      phoneNumber: "+12025550199",
      phoneNumberVerified: true,
      name: "Renamed Person",
    });
    const row = (await t.run((ctx) => ctx.db.get(a.userId)))!;
    expect(row).toMatchObject({
      phoneVerified: false,
      name: "Renamed Person",
      messageEmailsEnabled: true,
    });
    expect(row.phoneVerificationSource).toBeUndefined();
  });

  it("an unchanged update leaves the proofs alone", async () => {
    const t = setup();
    const a = await linked(t, "same@example.test");
    const before = await t.run((ctx) => ctx.db.get(a.userId));
    await updateAuthUser(t, a.user.id, { image: "https://example.test/a.png" });
    expect(await t.run((ctx) => ctx.db.get(a.userId))).toEqual(before);
  });
});
