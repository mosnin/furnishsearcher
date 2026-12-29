import { expect, it } from "vitest";
import { homeCollections } from "../lib/home-collections";
import catalog from "../vercel-preview/public-demo.json";
import destinations from "../convex/previewDestinations.json";
import sources from "../public/homes/sources.json";

const sample = [...catalog.listings, ...destinations];

it("groups every home by its destination with distinct local cover photos", () => {
  const rows = homeCollections(sample);
  const homes = rows.flatMap((row) => row.homes);
  expect(rows).toHaveLength(24);
  expect(homes).toHaveLength(88);
  expect(new Set(homes.map((h) => h.publicId)).size).toBe(88);
  expect(new Set(homes.map((h) => h.photos[0])).size).toBe(88);
  for (const { homes, filters } of rows) {
    expect(homes.length).toBeGreaterThan(0);
    for (const home of homes) {
      expect(home.state).toBe(filters.state);
      if (filters.city) expect(home.city).toBe(filters.city);
      if (filters.tags)
        expect("tags" in home && home.tags).toEqual(
          expect.arrayContaining(filters.tags),
        );
      expect(new Set(home.photos).size).toBe(5);
      if ("photoCaptions" in home) expect(home.photoCaptions).toHaveLength(5);
      for (const url of home.photos)
        expect(Object.hasOwn(sources, url.split("/").pop()!)).toBe(true);
    }
  }
});

it("retains neighborhoods and multi-city regions, without padding short rows", () => {
  const rows = homeCollections(destinations.slice(0, 16));
  expect(rows.map((row) => [row.title, row.homes.length])).toEqual([
    ["Florida Keys", 5],
    ["Mount Hood, Oregon", 5],
    ["Miami, Florida", 6],
  ]);
  expect(homeCollections([])).toEqual([]);
  const homes = destinations.filter(
    (h) => h.city === "Miami" && h.price < 3000,
  );
  expect(homeCollections(homes)).toEqual([
    {
      title: "Miami, Florida",
      homes,
      filters: { city: "Miami", state: "FL" },
    },
  ]);
});

it("distinguishes cities with the same name in different states", () => {
  expect(
    homeCollections([
      { city: "Portland", state: "OR" },
      { city: "Portland", state: "ME" },
    ]).map((row) => row.title),
  ).toEqual(["Portland, Oregon", "Portland, Maine"]);
});
