import { describe, expect, it } from "vitest";
import {
  AMENITIES,
  AMENITY_LABELS,
  amenityLabel,
  propertyTypeLabel,
} from "../lib/search-options";
import { intentChips } from "../lib/intent";
import { DAY, offerStartDates, travelerRequest } from "../lib/stays";

describe("amenity display labels", () => {
  it("labels every catalogue amenity in sentence case without changing stored values", () => {
    expect(Object.keys(AMENITY_LABELS).sort()).toEqual([...AMENITIES].sort());
    expect(amenityLabel("Air Conditioning")).toBe("Air conditioning");
    expect(amenityLabel("Dedicated Workspace")).toBe("Dedicated workspace");
    expect(amenityLabel("Step-free Entry")).toBe("Step-free entry");
    expect(amenityLabel("Washer/Dryer")).toBe("Washer/dryer");
    expect(amenityLabel("WiFi")).toBe("WiFi");
    // Owner-typed spellings of WiFi read as the catalogue's.
    expect(amenityLabel("Wi-Fi")).toBe("WiFi");
    expect(amenityLabel("Fast wifi")).toBe("Fast WiFi");
    expect(amenityLabel("TV")).toBe("TV");
    // Stored values are still the Title Case catalogue.
    expect(AMENITIES).toContain("Air Conditioning");
    for (const label of Object.values(AMENITY_LABELS))
      expect(label.split(/[\s/-]+/).slice(1).some((w) => /^[A-Z][a-z]/.test(w))).toBe(false);
  });

  it("sentence-cases owner-typed labels but keeps acronyms and lower-case text", () => {
    expect(amenityLabel("Smart TV")).toBe("Smart TV");
    expect(amenityLabel("Rooftop Deck")).toBe("Rooftop deck");
    expect(amenityLabel("covered parking")).toBe("covered parking");
  });

  it("uses the labels in search chips while the chip keys keep stored values", () => {
    const chips = intentChips({
      amenities: ["Air Conditioning", "Dedicated Workspace"],
      propertyTypes: ["Room"],
    });
    expect(chips).toEqual(
      expect.arrayContaining([
        { key: "amenity:Air Conditioning", label: "Air conditioning" },
        { key: "amenity:Dedicated Workspace", label: "Dedicated workspace" },
        { key: "type:Room", label: "Room for rent" },
      ]),
    );
    expect(propertyTypeLabel("Cabin")).toBe("Cabin");
  });
});

describe("special offer starting dates", () => {
  const today = 20_000 * DAY;
  it("starts from the traveler's requested dates when they are still bookable", () => {
    expect(
      offerStartDates({ moveIn: today + 10 * DAY, moveOut: today + 70 * DAY }, today),
    ).toEqual({ moveIn: today + 10 * DAY, moveOut: today + 70 * DAY });
  });
  it("falls back to a stay one week out for 90 days", () => {
    const fallback = { moveIn: today + 7 * DAY, moveOut: today + 97 * DAY };
    expect(offerStartDates({}, today)).toEqual(fallback);
    // A request whose move-in has passed cannot be offered as is.
    expect(
      offerStartDates({ moveIn: today - DAY, moveOut: today + 60 * DAY }, today),
    ).toEqual(fallback);
    expect(
      offerStartDates({ moveIn: today + 5 * DAY, moveOut: today + 5 * DAY }, today),
    ).toEqual(fallback);
  });

  it("answers the newest open request in the thread, never an offer or a reserved stay", () => {
    const row = (status: string, moveIn: number, origin?: "offer") => ({
      status,
      moveIn,
      moveOut: moveIn + 60 * DAY,
      occupants: 1,
      pets: false,
      ...(origin ? { origin } : {}),
    });
    const offer = row("offered", 1, "offer");
    const pending = row("pending", 2);
    const declined = row("declined", 3);
    const confirmed = row("confirmed", 4);
    expect(travelerRequest([offer, declined, pending])).toBe(pending);
    expect(travelerRequest([offer, declined])).toBe(declined);
    // Reserved dates are not a request to answer.
    expect(travelerRequest([confirmed, declined])).toBe(declined);
    expect(travelerRequest([confirmed])).toBeUndefined();
    expect(travelerRequest([offer])).toBeUndefined();
    expect(travelerRequest([])).toBeUndefined();
  });
});
