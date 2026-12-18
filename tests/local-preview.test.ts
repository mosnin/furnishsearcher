import { describe, expect, it } from "vitest";
import {
  localPreviewEnabled,
  localPreviewRequestAllowed,
  reservedPreviewEmail,
} from "../lib/local-preview";

const env = {
  NODE_ENV: "development",
  LOCAL_PREVIEW_ENABLED: "1",
  LOCAL_PREVIEW_ORIGIN: "http://127.0.0.1:3006",
  LOCAL_PREVIEW_ACCOUNT_FILE: ".auth/.tmp/preview.json",
  NEXT_PUBLIC_CONVEX_URL: "http://127.0.0.1:3210",
  NEXT_PUBLIC_CONVEX_SITE_URL: "http://127.0.0.1:3211",
};
const headers = () =>
  new Headers({
    host: "127.0.0.1:3006",
    origin: "http://127.0.0.1:3006",
    "sec-fetch-site": "same-origin",
  });
describe("local preview entry boundary", () => {
  it("requires explicit development mode, a reserved account file and loopback frontend, backend and auth site", () => {
    expect(localPreviewEnabled(env)).toBe(true);
    for (const overrides of [
      { NODE_ENV: "production" },
      { NODE_ENV: "test" },
      { LOCAL_PREVIEW_ENABLED: "0" },
      { LOCAL_PREVIEW_ORIGIN: "http://example.com:3006" },
      { LOCAL_PREVIEW_ORIGIN: "http://127.0.0.1:3006/path" },
      { NEXT_PUBLIC_CONVEX_URL: "https://example.convex.cloud" },
      { NEXT_PUBLIC_CONVEX_SITE_URL: "https://example.convex.site" },
      { NEXT_PUBLIC_CONVEX_SITE_URL: "http://user:pw@127.0.0.1:3211" },
      { LOCAL_PREVIEW_ACCOUNT_FILE: "" },
      { LOCAL_PREVIEW_ACCOUNT_FILE: "/etc/passwd.json" },
      { LOCAL_PREVIEW_ACCOUNT_FILE: "../secrets.json" },
    ])
      expect(localPreviewEnabled({ ...env, ...overrides })).toBe(false);
    expect(reservedPreviewEmail("globe-preview-owner@example.test")).toBe(true);
    for (const email of [
      "owner@example.test",
      "globe-preview-owner@example.com",
      "globe-preview-owner@example.test.evil.com",
      42,
    ])
      expect(reservedPreviewEmail(email)).toBe(false);
  });
  it("rejects cross-origin, forwarded and mismatched-host sign-in requests", () => {
    expect(localPreviewRequestAllowed(env, headers())).toBe(true);
    for (const [name, value] of [
      ["origin", "https://attacker.example"],
      ["host", "example.com:3006"],
      ["x-forwarded-host", "attacker.example"],
      ["sec-fetch-site", "cross-site"],
    ]) {
      const h = headers();
      h.set(name, value);
      expect(localPreviewRequestAllowed(env, h)).toBe(false);
    }
    const h = headers();
    h.delete("origin");
    expect(localPreviewRequestAllowed(env, h)).toBe(false);
    expect(
      localPreviewRequestAllowed({ ...env, NODE_ENV: "production" }, headers()),
    ).toBe(false);
  });
});
