import { createHmac } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Area C acceptance: the Ably token route answers 503 without a key and 401
 * without a session, grants one conversation channel with subscribe and
 * presence only, and the inbox renders no presence or typing UI while realtime
 * is off.
 */
const auth = vi.hoisted(() => ({
  isAuthenticated: vi.fn(async () => true),
  fetchAuthQuery: vi.fn(async (): Promise<unknown> => null),
}));
vi.mock("@/lib/auth-server", () => auth);
vi.mock("@/convex/_generated/api", () => ({
  api: { realtime: { capability: "realtime:capability" } },
}));

const KEY = "appid.keyid:topsecret";
const conversationId = "k57abcd0000000000000000000000000";
const grant = {
  clientId: "user-1",
  channel: `conversation:${conversationId}`,
  otherUserId: "user-2",
};
const post = async (body: unknown = { conversationId }) => {
  const { POST } = await import("../app/api/realtime/token/route");
  return POST(
    new Request("http://localhost/api/realtime/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
};

beforeEach(() => {
  auth.isAuthenticated.mockReset().mockResolvedValue(true);
  auth.fetchAuthQuery.mockReset().mockResolvedValue(grant);
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/realtime/token", () => {
  it("answers 503 without ABLY_API_KEY, before looking at the session", async () => {
    vi.stubEnv("ABLY_API_KEY", "");
    const res = await post();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ enabled: false });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(auth.isAuthenticated).not.toHaveBeenCalled();
  });

  it("answers 401 without a session", async () => {
    vi.stubEnv("ABLY_API_KEY", KEY);
    auth.isAuthenticated.mockResolvedValue(false);
    expect((await post()).status).toBe(401);
    auth.isAuthenticated.mockRejectedValue(new Error("no cookie"));
    expect((await post()).status).toBe(401);
    expect(auth.fetchAuthQuery).not.toHaveBeenCalled();
  });

  it("answers 400 without a conversation and 403 when Convex grants nothing", async () => {
    vi.stubEnv("ABLY_API_KEY", KEY);
    expect((await post({})).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect((await post({ conversationId: "x".repeat(65) })).status).toBe(400);
    auth.fetchAuthQuery.mockResolvedValue(null);
    expect((await post()).status).toBe(403);
    expect(auth.fetchAuthQuery).toHaveBeenCalledWith("realtime:capability", {
      conversationId,
    });
  });

  it("signs a token request for that one channel, subscribe and presence only", async () => {
    vi.stubEnv("ABLY_API_KEY", KEY);
    const res = await post();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      channel: grant.channel,
      clientId: "user-1",
      otherUserId: "user-2",
    });
    const request = body.tokenRequest;
    expect(request.keyName).toBe("appid.keyid");
    expect(request.clientId).toBe("user-1");
    expect(JSON.parse(request.capability)).toEqual({
      [grant.channel]: ["presence", "subscribe"].sort(),
    });
    expect(request.ttl).toBe(60 * 60 * 1000);
    // The MAC is Ably's documented HMAC over the request fields, with the secret.
    const signed = [
      request.keyName,
      request.ttl,
      request.capability,
      request.clientId,
      request.timestamp,
      request.nonce,
    ]
      .map((part) => `${part ?? ""}\n`)
      .join("");
    expect(request.mac).toBe(
      createHmac("sha256", "topsecret").update(signed).digest("base64"),
    );
    expect(JSON.stringify(body)).not.toContain("topsecret");
  });

  it("answers 500 without details when Convex fails", async () => {
    vi.stubEnv("ABLY_API_KEY", KEY);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    auth.fetchAuthQuery.mockRejectedValue(new Error("internal detail"));
    const res = await post();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("internal detail");
    errors.mockRestore();
  });
});

describe("presence rules", () => {
  it("counts only the other participant and only a fresh typing flag", async () => {
    const { presenceView, TYPING_TTL_MS } = await import("../lib/realtime");
    const now = 1_000_000;
    expect(presenceView([], "them", now)).toEqual({
      otherOnline: false,
      otherTyping: false,
    });
    expect(
      presenceView([{ clientId: "me", data: { typing: true, at: now } }], "them", now),
    ).toEqual({ otherOnline: false, otherTyping: false });
    expect(
      presenceView([{ clientId: "them", data: { typing: false, at: now } }], "them", now),
    ).toEqual({ otherOnline: true, otherTyping: false });
    expect(
      presenceView([{ clientId: "them", data: { typing: true, at: now - 100 } }], "them", now),
    ).toEqual({ otherOnline: true, otherTyping: true });
    expect(
      presenceView(
        [{ clientId: "them", data: { typing: true, at: now - TYPING_TTL_MS } }],
        "them",
        now,
      ).otherTyping,
    ).toBe(false);
    expect(
      presenceView([{ clientId: "them", data: { typing: "yes", at: now } }], "them", now)
        .otherTyping,
    ).toBe(false);
  });

  it("renders no typing or presence UI while realtime is off", async () => {
    const { PresenceDot, TypingIndicator } = await import(
      "../components/typing-indicator"
    );
    const off = { status: "off" as const, otherOnline: true, otherTyping: true };
    expect(
      renderToStaticMarkup(createElement(TypingIndicator, { presence: off, name: "Priya" })),
    ).toBe("");
    expect(renderToStaticMarkup(createElement(PresenceDot, { presence: off }))).toBe("");
    const live = { status: "live" as const, otherOnline: true, otherTyping: true };
    const typing = renderToStaticMarkup(
      createElement(TypingIndicator, { presence: live, name: "Priya" }),
    );
    expect(typing).toContain("Priya is typing");
    expect(
      renderToStaticMarkup(createElement(PresenceDot, { presence: live })),
    ).toContain("Online");
    const quiet = { status: "live" as const, otherOnline: false, otherTyping: false };
    expect(
      renderToStaticMarkup(createElement(TypingIndicator, { presence: quiet, name: "Priya" })),
    ).toBe("");
    expect(renderToStaticMarkup(createElement(PresenceDot, { presence: quiet }))).toBe("");
  });
});
