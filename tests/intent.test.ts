import { canonicalCity } from "@/lib/cities";
import { describe, expect, it } from "vitest";
import { parseIntent, intentChips } from "@/lib/intent";

describe("parseIntent", () => {
  it("parses the canonical example", () => {
    const i = parseIntent("rustic winter cabin in Arizona");
    expect(i.state).toBe("AZ");
    expect(i.propertyType).toBe("Cabin");
    expect(i.tags).toEqual(expect.arrayContaining(["style:rustic", "season:winter"]));
    expect(i.text).toBe("");
  });
  it("parses price, beds, pets", () => {
    const i = parseIntent("2 bedroom apartment in Austin under $2,500 pet friendly");
    expect(i).toMatchObject({ city: "Austin", state: "TX", bedrooms: 2, propertyType: "Apartment", maxPrice: 2500, petFriendly: true });
  });
  it("handles k suffix and ranges", () => {
    expect(parseIntent("condo under 3k").maxPrice).toBe(3000);
    const r = parseIntent("between $1500 and $2200 in Denver");
    expect(r).toMatchObject({ minPrice: 1500, maxPrice: 2200, city: "Denver", state: "CO" });
    expect(parseIntent("$1,800-$2,400 studio").maxPrice).toBe(2400);
  });
  it("handles uppercase state codes and city aliases", () => {
    expect(parseIntent("loft in Bend OR").state).toBe("OR");
    expect(parseIntent("nyc 3 months").city).toBe("New York");
    expect(parseIntent("nyc 3 months").stayMonths).toBe(3);
    expect(parseIntent("house near the beach, CA").state).toBe("CA");
  });
  it("does not treat lowercase words as state codes", () => {
    const i = parseIntent("quiet place in the mountains or near a lake");
    expect(i.state).toBeUndefined();
    expect(i.tags).toEqual(expect.arrayContaining(["feature:quiet", "setting:mountain", "setting:lake"]));
  });
  it("audience and remote work beat property type 'home'", () => {
    const i = parseIntent("travel nurse housing near hospital work from home friendly");
    expect(i.tags).toEqual(expect.arrayContaining(["audience:travel-nurse", "setting:medical-district", "audience:remote-work"]));
    expect(i.propertyType).toBeUndefined();
  });
  it("explicit state overrides city default", () => {
    const i = parseIntent("cottage in Portland Maine");
    expect(i.state).toBe("ME");
    expect(i.propertyType).toBe("Cottage");
  });
  it("washington dc vs washington state", () => {
    expect(parseIntent("apartment in washington dc").state).toBe("DC");
    expect(parseIntent("cabin in washington").state).toBe("WA");
  });
  it("keeps residual words", () => {
    const i = parseIntent("modern loft with skylights in Seattle");
    expect(i.text).toBe("skylights");
    expect(intentChips(i).map((c) => c.label)).toContain("Seattle, WA");
  });
  it("studio implies 0 bedrooms; empty is safe", () => {
    expect(parseIntent("studio in Chicago").bedrooms).toBe(0);
    expect(parseIntent("").tags).toEqual([]);
  });
});

describe("canonicalCity", () => {
  it("known cities get directory spelling; others are title-cased", () => {
    expect(canonicalCity("  denver ")).toBe("Denver");
    expect(canonicalCity("SAN ANTONIO")).toBe("San Antonio");
    expect(canonicalCity("coeur d'alene")).toBe("Coeur D'Alene");
    expect(canonicalCity("McAllen")).toBe("McAllen");
  });
});
