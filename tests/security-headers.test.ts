import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import { convexOrigins, reportOnlyCsp, securityHeaders } from "../lib/security-headers";

describe("security headers (04 H2)", () => {
  it("disables X-Powered-By and sends the headers on every path", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers!();
    const all = rules.find((rule) => rule.source === "/:path*");
    const keys = all!.headers.map((header) => header.key);
    expect(keys).toEqual([
      "Strict-Transport-Security",
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Cross-Origin-Opener-Policy",
      "Content-Security-Policy",
      "Content-Security-Policy-Report-Only",
    ]);
  });

  it("enforces only frame-ancestors and reports the full policy", () => {
    const headers = Object.fromEntries(securityHeaders().map((h) => [h.key, h.value]));
    expect(headers["Content-Security-Policy"]).toBe("frame-ancestors 'self'");
    expect(headers["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Strict-Transport-Security"]).toMatch(/max-age=63072000/);
    expect(headers["Content-Security-Policy-Report-Only"]).toMatch(/frame-ancestors 'self'/);
    expect(headers["Content-Security-Policy-Report-Only"]).toMatch(/object-src 'none'/);
  });

  it("allows the configured Convex deployment, its websocket and its site", () => {
    expect(convexOrigins("https://happy-otter-123.convex.cloud")).toEqual([
      "https://happy-otter-123.convex.cloud",
      "wss://happy-otter-123.convex.cloud",
      "https://happy-otter-123.convex.site",
    ]);
    const csp = reportOnlyCsp({
      convexUrl: "https://happy-otter-123.convex.cloud",
      rocketSignUiUrl: "https://sign.example.test/app?x=1",
    });
    expect(csp).toMatch(/connect-src [^;]*wss:\/\/happy-otter-123\.convex\.cloud/);
    expect(csp).toMatch(/frame-src [^;]*https:\/\/sign\.example\.test(;|\s|$)/);
    expect(csp).toMatch(/script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  });

  it("falls back to wildcard Convex hosts and ignores malformed URLs", () => {
    expect(convexOrigins(undefined)).toContain("wss://*.convex.cloud");
    expect(convexOrigins("not a url")).toContain("https://*.convex.site");
    expect(reportOnlyCsp({ rocketSignUiUrl: "javascript:alert(1)" })).not.toMatch(/javascript:/);
  });

  it("no longer allows the Clerk image host and serves modern formats", () => {
    const hosts = nextConfig.images!.remotePatterns!.map((p) => ("hostname" in p ? p.hostname : ""));
    expect(hosts).not.toContain("img.clerk.com");
    expect(nextConfig.images!.formats).toEqual(["image/avif", "image/webp"]);
  });
});
