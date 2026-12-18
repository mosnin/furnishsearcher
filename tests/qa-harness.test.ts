import React from "react";
import { renderToString } from "react-dom/server";
import {
  ConvexProvider,
  useQuery,
  usePaginatedQuery,
  type ConvexReactClient,
} from "convex/react";
import { makeFunctionReference } from "convex/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { qaFixturesEnabled } from "../lib/qa/gate";
import { mergeFixtures, resolveFixture } from "../lib/qa/fixtures";
import { QaConvexClient } from "../lib/qa/fake-convex";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

afterEach(() => vi.unstubAllEnvs());

describe("QA fixture gate", () => {
  it("is on only outside production with QA_FIXTURES=1", () => {
    expect(qaFixturesEnabled({ NODE_ENV: "development", QA_FIXTURES: "1" })).toBe(true);
    expect(qaFixturesEnabled({ NODE_ENV: "test", QA_FIXTURES: "1" })).toBe(true);
    expect(qaFixturesEnabled({ NODE_ENV: "production", QA_FIXTURES: "1" })).toBe(false);
    expect(qaFixturesEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(qaFixturesEnabled({ NODE_ENV: "development", QA_FIXTURES: "true" })).toBe(false);
    expect(qaFixturesEnabled({})).toBe(false);
  });

  it("the /qa pages are not found in production, even with QA_FIXTURES=1", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("QA_FIXTURES", "1");
    const screen = await import("../app/(qa)/qa/[screen]/page");
    const index = await import("../app/(qa)/qa/page");
    await expect(
      screen.default({ params: Promise.resolve({ screen: "d-shell-landlord-home" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(index.default()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("the /qa pages are not found in development without QA_FIXTURES=1", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("QA_FIXTURES", "");
    const screen = await import("../app/(qa)/qa/[screen]/page");
    await expect(
      screen.default({ params: Promise.resolve({ screen: "x" }) }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("QA fixture resolution", () => {
  const results = {
    "a:plain": { value: 1 },
    "a:nothing": null,
    "a:list": [{ id: 1 }],
    "a:cases": {
      $cases: [{ args: { folder: "archived" }, result: "archived" }],
      $default: "inbox",
    },
    "a:strict": { $cases: [{ args: { id: "x" }, result: 1 }] },
    "a:failing": { $error: "Not allowed." },
    "a:loading": { $loading: true },
  };

  it("answers values, cases, errors, loading and missing names", () => {
    expect(resolveFixture(results, "a:plain", {})).toEqual({ kind: "value", value: { value: 1 } });
    expect(resolveFixture(results, "a:nothing", {})).toEqual({ kind: "value", value: null });
    expect(resolveFixture(results, "a:cases", { folder: "archived", x: 1 })).toEqual({ kind: "value", value: "archived" });
    expect(resolveFixture(results, "a:cases", { folder: "all" })).toEqual({ kind: "value", value: "inbox" });
    expect(resolveFixture(results, "a:strict", { id: "y" })).toEqual({ kind: "missing" });
    expect(resolveFixture(results, "a:failing", {})).toEqual({ kind: "error", message: "Not allowed." });
    expect(resolveFixture(results, "a:loading", {})).toEqual({ kind: "loading" });
    expect(resolveFixture(results, "a:absent", {})).toEqual({ kind: "missing" });
  });

  it("turns an array into one finished page for paginated calls", () => {
    expect(
      resolveFixture(results, "a:list", { paginationOpts: { numItems: 5, cursor: null } }),
    ).toEqual({
      kind: "value",
      value: { page: [{ id: 1 }], isDone: true, continueCursor: "qa-end" },
    });
    expect(resolveFixture(results, "a:list", {})).toEqual({ kind: "value", value: [{ id: 1 }] });
  });

  it("merges fixtures key by key, last auth wins", () => {
    const user = { id: "u", name: "N", email: "n@example.test" };
    expect(
      mergeFixtures([
        { auth: { user }, results: { "a:x": 1, "a:y": 1 } },
        { results: { "a:y": 2 } },
      ]),
    ).toEqual({ auth: { user }, results: { "a:x": 1, "a:y": 2 } });
    expect(mergeFixtures([{ auth: { user } }, { auth: null }]).auth).toBeNull();
  });
});

describe("QA Convex client", () => {
  const plain = makeFunctionReference<"query">("inbox:summary");
  const paged = makeFunctionReference<"query">("inbox:list");
  const absent = makeFunctionReference<"query">("inbox:absent");
  const failing = makeFunctionReference<"query">("inbox:failing");
  const write = makeFunctionReference<"mutation">("messages:send");
  const client = () =>
    new QaConvexClient(
      mergeFixtures([
        {
          results: {
            "inbox:summary": { unread: 3 },
            "inbox:list": [{ name: "Jordan" }, { name: "Priya" }],
            "inbox:failing": { $error: "Sign in first." },
            "messages:send": "message-id",
          },
        },
      ]),
    );

  it("serves the real useQuery and usePaginatedQuery hooks", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    function Probe() {
      const summary = useQuery(plain) as { unread: number } | undefined;
      const missing = useQuery(absent);
      const list = usePaginatedQuery(paged, {}, { initialNumItems: 5 });
      return React.createElement(
        "p",
        null,
        `${summary?.unread}|${missing === undefined ? "loading" : "?"}|${list.status}|${list.results
          .map((r) => (r as { name: string }).name)
          .join(",")}`,
      );
    }
    const qa = client();
    const html = renderToString(
      React.createElement(
        ConvexProvider,
        { client: qa.asReactClient() as ConvexReactClient },
        React.createElement(Probe),
      ),
    );
    expect(html).toContain("3|loading|Exhausted|Jordan,Priya");
    expect([...qa.missing]).toEqual(["query inbox:absent"]);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining("no fixture for query inbox:absent"));
    errors.mockRestore();
  });

  it("throws a userError-style ConvexError for $error queries", () => {
    function Probe() {
      useQuery(failing);
      return null;
    }
    expect(() =>
      renderToString(
        React.createElement(
          ConvexProvider,
          { client: client().asReactClient() },
          React.createElement(Probe),
        ),
      ),
    ).toThrow("Sign in first.");
  });

  it("resolves mutations from fixtures and keeps query results stable", async () => {
    const qa = client();
    await expect(qa.mutation(write, {})).resolves.toBe("message-id");
    const first = qa.watchQuery(plain, {}).localQueryResult();
    expect(qa.watchQuery(plain, {}).localQueryResult()).toBe(first);
    const onChange = vi.fn();
    qa.setAuth(async () => "t", onChange);
    await Promise.resolve();
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
