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
