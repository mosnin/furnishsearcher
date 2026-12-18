import { describe, expect, it } from "vitest";
import {
  TAGS,
  TAG_IDS,
  buildSearchText,
  effectiveTags,
  listingHasTag,
  sanitizeTags,
  PROPERTY_TYPE_SYNONYMS,
} from "../lib/taxonomy";
import { AMENITIES, PROPERTY_TYPES } from "../lib/search-options";
import { matchesSearch } from "../lib/search";

const listing = {
  title: "Log home near Flagstaff",
  description: "A wood stove, snowy trails and a quiet porch. Remote work friendly.",
  city: "Flagstaff",
  state: "Arizona",
  zip: "86001",
  address: "PRIVATE STREET 12",
  propertyType: "Cabin",
  amenities: ["WiFi", "Balcony"],
  tags: ["rustic"],
  price: 2100,
  bedrooms: 2,
  bathrooms: 1,
  petFriendly: false,
  utilitiesIncluded: false,
  parkingIncluded: true,
};

describe("taxonomy", () => {
  it("has unique slugs and never duplicates amenities or property types", () => {
    expect(new Set(TAG_IDS).size).toBe(TAGS.length);
    for (const id of TAG_IDS) expect(id).toMatch(/^[a-z][a-z-]*$/);
    const amenities = AMENITIES.map((a) => a.toLowerCase());
    for (const tag of TAGS) expect(amenities).not.toContain(tag.label.toLowerCase());
    expect(Object.keys(PROPERTY_TYPE_SYNONYMS).sort()).toEqual(
      [...PROPERTY_TYPES].sort(),
    );
    expect(PROPERTY_TYPES).toEqual(
      expect.arrayContaining(["Cabin", "Cottage", "Loft", "Guesthouse"]),
    );
  });

  it("sanitizes owner tags to known ids, in vocabulary order, capped", () => {
    expect(sanitizeTags(["winter", "RUSTIC", "haunted", "winter"])).toEqual([
      "rustic",
      "winter",
    ]);
    expect(sanitizeTags(TAG_IDS)).toHaveLength(16);
  });

  it("derives tags from amenities", () => {
    expect(effectiveTags(listing)).toEqual(["rustic", "outdoor-space"]);
  });

  it("indexes tags, place names and type words, but not the street address", () => {
    const text = buildSearchText(listing);
    expect(text).toContain("Rustic");
    expect(text).toContain("lodge");
    expect(text).toContain("AZ Arizona");
    expect(text).toContain("chalet");
    expect(text).toContain("Outdoor space");
    expect(text).not.toContain("PRIVATE STREET");
    expect(buildSearchText({ ...listing, description: "x".repeat(20000) }).length)
      .toBeLessThanOrEqual(6000);
  });

  it("matches a tag the description names, but not an ambiguous word", () => {
    expect(listingHasTag(listing, "rustic")).toBe(true);
    // Description matching uses whole phrases: "snowy" is not "snow".
    expect(listingHasTag(listing, "winter")).toBe(false);
    expect(listingHasTag({ ...listing, description: "Snow all winter." }, "winter")).toBe(true);
    expect(listingHasTag(listing, "fireplace")).toBe(true); // wood stove
    expect(listingHasTag(listing, "quiet")).toBe(true);
    expect(listingHasTag(listing, "views")).toBe(false);
    expect(
      listingHasTag({ ...listing, description: "View the photos below." }, "views"),
    ).toBe(false);
    expect(
      listingHasTag({ ...listing, description: "Remote work friendly." }, "countryside"),
    ).toBe(false);
  });

  it("requires every tag and every word in matchesSearch", () => {
    expect(matchesSearch(listing, { tags: ["rustic", "fireplace"] })).toBe(true);
    expect(matchesSearch(listing, { tags: ["rustic", "beach"] })).toBe(false);
    expect(matchesSearch(listing, { text: "trail" })).toBe(true);
    expect(matchesSearch(listing, { text: "trail skylight" })).toBe(false);
    expect(matchesSearch(listing, { text: "street" })).toBe(false);
  });
});
