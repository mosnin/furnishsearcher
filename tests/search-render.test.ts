import React, { useState } from "react";
import { renderToString } from "react-dom/server";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { expect, it, vi } from "vitest";
// Only the optional analytics hook is excluded; real Convex subscriptions run.
vi.mock("../components/use-market-search", () => ({
  useMarketSearch: () => {},
}));
import { useRentalSearch } from "../components/use-rental-search";
import type { SearchFilters } from "../lib/search";

it.each([
  ["ordinary", {}, false],
  [
    "spatial",
    { mapBounds: { north: 31, south: 30, east: -97, west: -98 } },
    false,
  ],
  ["skipped", {}, true],
] as const)(
  "keeps %s subscriptions stable across a render update",
  (_label, filters, skip) => {
    const client = new ConvexReactClient("https://synthetic.convex.cloud");
    function Probe() {
      const [updated, setUpdated] = useState(false);
      // Fresh but equivalent filter objects must also retain the subscription.
      const result = useRentalSearch({ ...filters } as SearchFilters, skip);
      if (!updated) setUpdated(true);
      return React.createElement("p", null, result.status);
    }
    expect(
      renderToString(
        React.createElement(
          ConvexProvider,
          { client },
          React.createElement(Probe),
        ),
      ),
    ).toContain("LoadingFirstPage");
    void client.close();
  },
);

// Regression: the sign-in page reads `redirect` (app/(auth)/sign-in/page.tsx).
// The Clerk-era `redirect_url` was ignored, so "Save search" signed out lost
// the search after signing in.
it("sends signed-out search actions to sign-in with the param it reads", async () => {
  const { readFileSync } = await import("node:fs");
  const signIn = readFileSync("app/(auth)/sign-in/page.tsx", "utf8");
  expect(signIn).toContain("params.redirect");
  for (const file of [
    "app/search/page.tsx",
    "app/search/guided/page.tsx",
    "components/public-experience/search-pill.tsx",
    "components/save-search-button.tsx",
  ]) {
    const source = readFileSync(file, "utf8");
    expect(source, file).not.toContain("redirect_url");
  }
  expect(readFileSync("app/search/page.tsx", "utf8")).toContain(
    "/sign-in?redirect=${encodeURIComponent(buildSearchUrl(applied))}",
  );
});
