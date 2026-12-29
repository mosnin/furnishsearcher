import { describe, expect, it } from "vitest";
import sample from "../convex/previewDestinations.json";
import {
  describeIntent,
  hasIntent,
  intentChips,
  intentFilters,
  parseIntent,
  removeChip,
} from "../lib/intent";
import {
  buildSearchUrl,
  matchesSearch,
  normalizeSearch,
  parseSearchParams,
} from "../lib/search";

describe("parseIntent", () => {
  it("reads the canonical request without AI", () => {
    const intent = parseIntent("rustic winter cabin in Arizona");
    expect(intent.state).toBe("AZ");
    expect(intent.propertyTypes).toEqual(["Cabin"]);
    expect(intent.tags).toEqual(expect.arrayContaining(["rustic", "winter"]));
    expect(intent.tags).toHaveLength(2);
    expect(intent.text).toBeUndefined();
    expect(intent.city).toBeUndefined();
    // The output is valid Globe search criteria as is.
    expect(normalizeSearch(intentFilters(intent))).toMatchObject({
      state: "AZ",
      propertyTypes: ["Cabin"],
      tags: ["rustic", "winter"],
    });
  });

  it("reads price, rooms, pets and a catalog city", () => {
    expect(
      parseIntent("2 bedroom apartment in Austin under $2,500 pet friendly"),
    ).toMatchObject({
      city: "Austin",
      state: "TX",
      bedrooms: 2,
      propertyTypes: ["Apartment"],
      maxPrice: 2500,
      petFriendly: true,
    });
  });

  it("reads k suffixes, ranges and minimums", () => {
    expect(parseIntent("condo under 3k").maxPrice).toBe(3000);
    expect(parseIntent("between $1500 and $2200 in Denver")).toMatchObject({
      minPrice: 1500,
      maxPrice: 2200,
      city: "Denver",
      state: "CO",
    });
    expect(parseIntent("$1,800-$2,400 studio")).toMatchObject({
      minPrice: 1800,
      maxPrice: 2400,
      propertyTypes: ["Studio"],
    });
    expect(parseIntent("loft at least $1,000").minPrice).toBe(1000);
    expect(parseIntent("3 bath house for 4 guests")).toMatchObject({
      bathrooms: 3,
      occupants: 4,
      propertyTypes: ["House"],
    });
  });

  it("reads uppercase state codes and city aliases, never lowercase words", () => {
    expect(parseIntent("loft in Bend OR")).toMatchObject({
      city: "Bend",
      state: "OR",
      propertyTypes: ["Loft"],
    });
    // A town outside the catalog stays as a searchable word.
    expect(parseIntent("loft in Sisters OR")).toMatchObject({
      state: "OR",
      propertyTypes: ["Loft"],
      text: "sisters",
    });
    expect(parseIntent("nyc 3 months")).toMatchObject({
      city: "New York",
      state: "NY",
    });
    expect(parseIntent("nyc 3 months").text).toBeUndefined();
    expect(parseIntent("house near the beach, ca").state).toBe("CA");
    const words = parseIntent("quiet place in the mountains or near a lake");
    expect(words.state).toBeUndefined();
    expect(words.tags).toEqual(
      expect.arrayContaining(["quiet", "mountain", "lakefront"]),
    );
    // "IN" is a word here, not Indiana, because Utah is named.
    expect(parseIntent("cabin IN Utah").state).toBe("UT");
  });

  it("lets an explicit state win over the city's usual state", () => {
    expect(parseIntent("cottage in Portland Maine")).toMatchObject({
      city: "Portland",
      state: "ME",
      propertyTypes: ["Cottage"],
    });
    expect(parseIntent("Portland, ME loft").state).toBe("ME");
    expect(parseIntent("apartment in washington dc")).toMatchObject({
      city: "Washington",
      state: "DC",
    });
    expect(parseIntent("cabin in washington").state).toBe("WA");
    expect(parseIntent("New Orleans, LA studio").state).toBe("LA");
  });

  it("reads audiences before property types", () => {
    const intent = parseIntent(
      "travel nurse housing near hospital, work from home",
    );
    expect(intent.tags).toEqual(
      expect.arrayContaining(["travel-nurses", "near-hospitals", "remote-work"]),
    );
    expect(intent.propertyTypes).toBeUndefined();
  });

  it("maps amenity words onto Globe amenities, not tags", () => {
    const intent = parseIntent("modern condo with a pool, gym and washer/dryer");
    expect(intent.amenities).toEqual(
      expect.arrayContaining(["Pool", "Gym", "Washer/Dryer"]),
    );
    expect(intent.tags).toEqual(["modern"]);
    expect(normalizeSearch(intentFilters(intent)).amenities).toEqual([
      "Gym",
      "Pool",
      "Washer/Dryer",
    ]);
  });

  it("keeps unmapped words as free text and is safe on empty input", () => {
    const intent = parseIntent("modern loft with skylights in Seattle");
    expect(intent.text).toBe("skylights");
    expect(intentChips(intent).map((c) => c.label)).toContain("Seattle, WA");
    expect(parseIntent("")).toEqual({ raw: "" });
    expect(parseIntent("   ")).toEqual({ raw: "" });
    expect(parseIntent("x".repeat(400)).raw).toHaveLength(300);
    expect(hasIntent(parseIntent("Austin, TX"))).toBe(false);
    expect(hasIntent(parseIntent("cabin"))).toBe(true);
  });

  it("does not turn a studio into a bedroom count", () => {
    expect(parseIntent("studio in Chicago").bedrooms).toBeUndefined();
  });

  it("reads a lowercase state code typed after its city as the place", () => {
    // Regression: "tx" stayed behind as a free word, so the search required
    // every listing to mention "tx" and the header read "mentioning “tx”".
    for (const query of ["2 bedroom in austin tx", "2 bedroom in austin, tx"]) {
      const intent = parseIntent(query);
      expect(intent).toMatchObject({ city: "Austin", state: "TX", bedrooms: 2 });
      expect(intent.text).toBeUndefined();
    }
    // A code that is not the city's own state is not swallowed.
    expect(parseIntent("austin in july").state).toBe("TX");
  });
});

describe("intent chips and the search URL", () => {
  it("round-trips text and tags through /search", () => {
    const filters = normalizeSearch({
      ...intentFilters(parseIntent("rustic winter cabin in Arizona with skylights")),
    });
    const url = buildSearchUrl(filters);
    expect(url).toContain("text=skylights");
    expect(url).toContain(`tags=${encodeURIComponent("rustic,winter")}`);
    expect(
      parseSearchParams(new URL(url, "https://app.example.test").searchParams),
    ).toEqual(filters);
    expect(
      parseSearchParams(new URLSearchParams("text=Skylights%20 &tags=winter,rustic")),
    ).toMatchObject({ text: "skylights", tags: ["rustic", "winter"] });
  });

  it("rejects unknown tags and overlong text", () => {
    expect(() => parseSearchParams(new URLSearchParams("tags=haunted"))).toThrow(
      "Unknown search tag",
    );
    expect(() => normalizeSearch({ text: "word ".repeat(20) + "x" })).not.toThrow();
    expect(() =>
      normalizeSearch({ text: Array.from({ length: 17 }, (_, i) => `w${i}`).join(" ") }),
    ).toThrow("Shorten");
  });

  it("removes one criterion per chip", () => {
    const filters = normalizeSearch(
      intentFilters(
        parseIntent("rustic winter cabin in Arizona under $2k 2 beds pets ok"),
      ),
    );
    const chips = intentChips(filters);
    expect(chips.map((c) => c.label)).toEqual([
      "Arizona",
      "Cabin",
      "Rustic",
      "Winter",
      "Up to $2,000 / month",
      "2+ bedrooms",
      "Pet friendly",
    ]);
    expect(removeChip(filters, "tag:rustic").tags).toEqual(["winter"]);
    expect(removeChip(filters, "type:Cabin").propertyTypes).toBeUndefined();
    expect(removeChip(filters, "place").state).toBeUndefined();
    expect(removeChip(filters, "price").maxPrice).toBeUndefined();
    expect(removeChip(filters, "petFriendly").petFriendly).toBeUndefined();
    expect(() => normalizeSearch(removeChip(filters, "tag:winter"))).not.toThrow();
  });

  it("describes criteria as a query that parses back to them", () => {
    const filters = normalizeSearch(
      intentFilters(parseIntent("rustic winter cabin in Arizona")),
    );
    const sentence = describeIntent(filters);
    expect(sentence).toBe("Rustic winter cabin in Arizona");
    expect(normalizeSearch(intentFilters(parseIntent(sentence)))).toEqual(filters);
    expect(describeIntent({ city: "Austin", state: "TX" })).toBe("Austin, TX");
    expect(describeIntent({})).toBe("");
  });

  it("describes free words after the place and still parses back", () => {
    const filters = normalizeSearch(
      intentFilters(parseIntent("rustic cabin in Arizona with a blue shutters")),
    );
    expect(filters.text).toBe("blue shutters");
    const sentence = describeIntent(filters);
    expect(sentence).toBe("Rustic cabin in Arizona, mentioning “blue shutters”");
    expect(normalizeSearch(intentFilters(parseIntent(sentence)))).toEqual(filters);
    expect(describeIntent({ text: "loft" })).toBe("Mentioning “loft”");
  });
});

describe("negated features and guest counts", () => {
  it("does not read a ruled-out feature as a wish, or keep it as free text", () => {
    const notPets = parseIntent("not pet friendly please");
    expect(notPets.petFriendly).toBeUndefined();
    expect(notPets.text).toBeUndefined();
    const noPool = parseIntent("loft in Austin without a pool");
    expect(noPool.amenities).toBeUndefined();
    expect(noPool.text).toBeUndefined();
    expect(parseIntent("with parking, no pets")).toMatchObject({ parkingIncluded: true });
    expect(parseIntent("no smoking, pets ok").petFriendly).toBe(true);
    // A later positive mention still counts.
    expect(parseIntent("no gym but a pool and a gym nearby").amenities).toEqual(
      expect.arrayContaining(["Pool", "Gym"]),
    );
  });

  it("reads 'max 2 guests' as occupants, not a price", () => {
    const intent = parseIntent("max 2 guests in Austin");
    expect(intent.maxPrice).toBeUndefined();
    expect(intent.occupants).toBe(2);
    expect(parseIntent("max $2,500 for 2 guests").maxPrice).toBe(2500);
  });
});

describe("destination requests against the preview catalog", () => {
  it.each([
    ["modern apartment in Tokyo for under $2k", [1780]],
    ["a cozy flat with a balcony in Lisbon", [1680]],
    ["a villa with a pool in Bali", [1590, 2180]],
    ["a two bedroom apartment in Cape Town with ocean views", [2280]],
    ["a flat in Notting Hill, London", [3420]],
    ["a loft in Mexico City", [1700]],
    ["modern studio in Montreal", []],
    ["a beach house with a rustic feel in the Florida Keys", [2650, 2850, 3150]],
    ["a cozy cabin in the woods in Oregon", [1840, 1975, 2275, 2390, 2780]],
    ["an upscale luxury condo in Miami with marble floors", [3450, 3995, 4350]],
    ["modern apartment in downtown Brickell, Miami with a two bedroom with modern aesthetics, fully furnished under $3,500 a month", [2875, 3350]],
    ["2-bedroom apartment in Brickell under $3.5k/mo", [2875, 3350]],
    ["2-bedroom apartment in Brickell under $2,000/month", []],
    ["Mount Hood, Oregon", [1840, 1975, 2275, 2390, 2780]],
  ] as const)("keeps the location and constraints in %s", (request, prices) => {
    const parsed = normalizeSearch(intentFilters(parseIntent(request)));
    const query = buildSearchUrl(parsed).split("?")[1];
    const filters = parseSearchParams(new URLSearchParams(query));
    expect(filters.text).toBeUndefined();
    expect(filters).toEqual(parsed);
    const results = sample.filter(home => matchesSearch({
      ...home, _id: home.publicId, amenities: home.extras, parkingIncluded: true,
      utilitiesIncluded: true, maxOccupancy: home.bedrooms * 2,
    }, filters));
    expect(results.map(h => h.price).sort((a, b) => a - b)).toEqual(prices);
  });
});
