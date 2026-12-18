import { afterEach, describe, expect, it, vi } from "vitest";
import { safeReturnTo } from "../lib/auth-redirect";
import { authErrorMessage } from "../components/auth/auth-errors";

afterEach(() => vi.unstubAllEnvs());

describe("returnTo sanitization (02 section 5.1)", () => {
  it("keeps same-origin relative paths with their query and hash", () => {
    expect(safeReturnTo("/search?city=Austin#map")).toBe("/search?city=Austin#map");
    expect(safeReturnTo("/dashboard/landlord")).toBe("/dashboard/landlord");
    expect(safeReturnTo("/listings/abc/request?from=save")).toBe(
      "/listings/abc/request?from=save",
    );
  });
  it("falls back for anything that could leave the site or loop back into sign-in", () => {
    for (const value of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "\\\\evil.example",
      "/\tevil",
      "javascript:alert(1)",
      "evil.example",
      "",
      "/sign-in",
      "/sign-up?redirect=/x",
      "/" + "a".repeat(3000),
      null,
      undefined,
    ])
      expect(safeReturnTo(value as string | null | undefined, "/home")).toBe("/home");
  });
});

describe("auth error text", () => {
  it("maps Better Auth codes to plain sentences and never echoes server text", () => {
    expect(authErrorMessage({ code: "INVALID_OTP" })).toMatch(/not right/);
    expect(authErrorMessage({ code: "OTP_EXPIRED" })).toMatch(/expired/);
    expect(authErrorMessage({ code: "TOO_MANY_ATTEMPTS" })).toMatch(/new one/);
    expect(authErrorMessage({ status: 429 })).toMatch(/Too many attempts/);
    expect(authErrorMessage({ code: "MISSING_RESPONSE" })).toMatch(/security check/);
    expect(authErrorMessage({ status: 403, message: "internal detail" })).toMatch(
      /not available/,
    );
    expect(
      authErrorMessage({ code: "SOMETHING_NEW", message: "stack trace" }),
    ).toBe("Something went wrong. Try again.");
  });
});

describe("lazy Next.js auth helpers (00-plan A2)", () => {
  it("imports with no environment and fails only when used", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", undefined);
    vi.stubEnv("NEXT_PUBLIC_CONVEX_SITE_URL", undefined);
    vi.resetModules();
    const server = await import("../lib/auth-server");
    expect(() =>
      server.handler.GET(new Request("http://localhost/api/auth/get-session")),
    ).toThrow("Sign-in is not configured");
    expect(typeof server.fetchAuthQuery).toBe("function");
  });
  it("derives the .convex.site URL from the deployment URL when not set", async () => {
    const { convexSiteUrl } = await import("../lib/auth-server");
    expect(
      convexSiteUrl({ NEXT_PUBLIC_CONVEX_URL: "https://happy-otter-1.convex.cloud" }),
    ).toBe("https://happy-otter-1.convex.site");
    expect(
      convexSiteUrl({
        NEXT_PUBLIC_CONVEX_URL: "http://127.0.0.1:3210",
        NEXT_PUBLIC_CONVEX_SITE_URL: "http://127.0.0.1:3211",
      }),
    ).toBe("http://127.0.0.1:3211");
    expect(convexSiteUrl({ NEXT_PUBLIC_CONVEX_URL: "http://127.0.0.1:3210" })).toBe(
      undefined,
    );
  });
});

describe("auth proxy headers (rate limiting per visitor)", () => {
  it("forwards the platform IP with the proxy secret and drops forged copies", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://happy-otter-1.convex.cloud");
    vi.stubEnv("NEXT_PUBLIC_CONVEX_SITE_URL", undefined);
    vi.stubEnv("AUTH_PROXY_SECRET", "synthetic-proxy-secret");
    vi.stubEnv("AUTH_CLIENT_IP_HEADER", undefined);
    vi.resetModules();
    const server = await import("../lib/auth-server");
    const sent = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}", { status: 200 }));
    try {
      await server.handler.POST(
        new Request("https://globe.example.test/api/auth/email-otp/send-verification-otp", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-real-ip": "203.0.113.5",
            "x-forwarded-for": "6.6.6.6, 203.0.113.5",
            "x-globe-client-ip": "6.6.6.6",
            "x-globe-auth-proxy": "forged",
          },
          body: JSON.stringify({ email: "a@example.test", type: "sign-in" }),
        }),
      );
      const [url, init] = sent.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(
        "https://happy-otter-1.convex.site/api/auth/email-otp/send-verification-otp",
      );
      const headers = new Headers(init.headers);
      expect(headers.get("x-globe-client-ip")).toBe("203.0.113.5");
      expect(headers.get("x-globe-auth-proxy")).toBe("synthetic-proxy-secret");
      expect(new TextDecoder().decode(init.body as ArrayBuffer)).toContain(
        "a@example.test",
      );
    } finally {
      sent.mockRestore();
    }
  });

  it("trusts only a single, plain address from the configured platform header", async () => {
    const { platformClientIp, proxiedAuthHeaders } = await import("../lib/auth-proxy");
    const h = (init: Record<string, string>) => new Headers(init);
    expect(platformClientIp(h({ "x-real-ip": "2001:db8::1" }), {})).toBe("2001:db8::1");
    for (const value of ["1.2.3.4, 5.6.7.8", "999.1.1.1", "evil", "1.2.3.4:80", ""])
      expect(platformClientIp(h({ "x-real-ip": value }), {})).toBeNull();
    // Hosts other than Vercel name their own header.
    expect(
      platformClientIp(h({ "cf-connecting-ip": "198.51.100.7", "x-real-ip": "1.1.1.1" }), {
        AUTH_CLIENT_IP_HEADER: "CF-Connecting-IP",
      }),
    ).toBe("198.51.100.7");
    // Without a secret nothing is vouched for, and forged copies are still dropped.
    const plain = proxiedAuthHeaders(
      h({ "x-real-ip": "1.1.1.1", "x-globe-client-ip": "6.6.6.6" }),
      {},
    );
    expect(plain.has("x-globe-client-ip")).toBe(false);
    expect(plain.has("x-globe-auth-proxy")).toBe(false);
  });

  it("refuses to forward in production without the proxy secret", async () => {
    const { forwardedAuthRequest } = await import("../lib/auth-server");
    const request = new Request("https://globe.example.test/api/auth/get-session");
    expect(() => forwardedAuthRequest(request, { NODE_ENV: "production" })).toThrow(
      "AUTH_PROXY_SECRET",
    );
    expect(() => forwardedAuthRequest(request, { NODE_ENV: "development" })).not.toThrow();
  });

  it("keeps the client IP on the Convex side only when the secret matches", async () => {
    const { trustedAuthRequest } = await import("../lib/auth-proxy");
    const env = { AUTH_PROXY_SECRET: "s3cret" };
    const make = (secret?: string) =>
      new Request("https://x.convex.site/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "x-globe-client-ip": "203.0.113.5",
          ...(secret ? { "x-globe-auth-proxy": secret } : {}),
        },
        body: "{}",
      });
    const trusted = trustedAuthRequest(make("s3cret"), env);
    expect(trusted.headers.get("x-globe-client-ip")).toBe("203.0.113.5");
    expect(trusted.headers.has("x-globe-auth-proxy")).toBe(false);
    expect(await trusted.text()).toBe("{}");
    for (const forged of [make("s3cre"), make("wrong!"), make()])
      expect(trustedAuthRequest(forged, env).headers.has("x-globe-client-ip")).toBe(false);
    // No secret configured: nothing is trusted.
    expect(trustedAuthRequest(make("s3cret"), {}).headers.has("x-globe-client-ip")).toBe(
      false,
    );
  });
});

describe("captcha headers on every captcha endpoint call", () => {
  it("passes the Turnstile token wherever the client calls a captcha-checked endpoint", async () => {
    const { readFileSync } = await import("node:fs");
    const { captchaHeaders } = await import("../components/turnstile");
    expect(captchaHeaders("t", true)).toEqual({ headers: { "x-captcha-response": "t" } });
    expect(captchaHeaders(null, true)).toEqual({});
    expect(captchaHeaders("t", false)).toEqual({});
    // convex/auth.ts lists these endpoints for the captcha plugin; a call site that
    // forgets the token fails for everyone once TURNSTILE_SECRET_KEY is set.
    const files = [
      "components/auth/auth-form.tsx",
      "app/account/security/page.tsx",
      "components/message-email-settings.tsx",
    ];
    let calls = 0;
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(
        /authClient\.(?:emailOtp\.sendVerificationOtp|signUp\.email|signIn\.email)\(/g,
      )) {
        calls++;
        const call = source.slice(match.index, source.indexOf(");", match.index));
        expect(call, `${file}: ${call}`).toMatch(/captcha/i);
      }
    }
    expect(calls).toBeGreaterThanOrEqual(5);
  });
});
