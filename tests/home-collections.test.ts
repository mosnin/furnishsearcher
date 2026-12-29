import { expect, it } from "vitest";
import { homeCollections } from "../lib/home-collections";
import catalog from "../vercel-preview/public-demo.json";
import sources from "../public/homes/sources.json";

it("puts every preview home in one matching row with a distinct local cover", () => {
  const rows = homeCollections(catalog.listings);
  expect(rows.length).toBe(5);
  expect(rows[0].homes).toEqual(catalog.listings.slice(0, 6));
  expect(rows[1].homes.every(h => h.price < 2200)).toBe(true);
  expect(rows[2].homes.every(h => h.petFriendly)).toBe(true);
  expect(rows[3].homes.every(h => h.bedrooms <= 1)).toBe(true);
  expect(rows[4].homes.every(h => h.bedrooms === 2)).toBe(true);
  const homes = rows.flatMap(row => row.homes);
  expect(homes).toHaveLength(36);
  expect(new Set(homes.map(h => h._id)).size).toBe(36);
  expect(new Set(homes.map(h => h.photos[0])).size).toBe(36);
  for (const home of homes) {
    expect(new Set(home.photos).size).toBe(5);
    expect(home.photoCaptions).toHaveLength(5);
    for (const url of home.photos) expect(Object.hasOwn(sources, url.split("/").pop()!)).toBe(true);
  }
});

it("omits empty categories and preserves larger homes", () => {
  expect(homeCollections([])).toEqual([]);
  const home = { bedrooms: 4, price: 4000, petFriendly: false };
  expect(homeCollections(Array(8).fill(home)).map(r => r.homes.length)).toEqual([6, 2]);
});
