export const PROPERTY_TYPES = [
  "Apartment",
  "House",
  "Condo",
  "Studio",
  "Townhouse",
  "Room",
  "Cabin",
  "Cottage",
  "Loft",
  "Guesthouse",
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];
export const AMENITIES = [
  "WiFi",
  "Parking",
  "Washer/Dryer",
  "Air Conditioning",
  "Heating",
  "Kitchen",
  "Gym",
  "Pool",
  "Pet Friendly",
  "Dishwasher",
  "TV",
  "Balcony",
  "Utilities Included",
  "Elevator",
  "Doorman",
  "Dedicated Workspace",
  "Step-free Entry",
  "Wheelchair Accessible",
  "Accessible Bathroom",
] as const;
export const SORT_OPTIONS = [
  "recommended",
  "newest",
  "price_asc",
  "price_desc",
  "most_viewed",
] as const;

// These features have their own labeled switches in the owner editor.
export const OWNER_AMENITIES = AMENITIES.filter(
  (label) => !["Pet Friendly", "Parking", "Utilities Included"].includes(label),
);

export type Amenity = (typeof AMENITIES)[number];

/**
 * How each catalogue amenity reads on screen, in Getaway's sentence case. The
 * stored values above stay as they are (listings, saved searches, housing
 * requests and the search index all hold them); only the label changes.
 */
export const AMENITY_LABELS: Record<Amenity, string> = {
  WiFi: "WiFi",
  Parking: "Parking",
  "Washer/Dryer": "Washer/dryer",
  "Air Conditioning": "Air conditioning",
  Heating: "Heating",
  Kitchen: "Kitchen",
  Gym: "Gym",
  Pool: "Pool",
  "Pet Friendly": "Pet friendly",
  Dishwasher: "Dishwasher",
  TV: "TV",
  Balcony: "Balcony",
  "Utilities Included": "Utilities included",
  Elevator: "Elevator",
  Doorman: "Doorman",
  "Dedicated Workspace": "Dedicated workspace",
  "Step-free Entry": "Step-free entry",
  "Wheelchair Accessible": "Wheelchair accessible",
  "Accessible Bathroom": "Accessible bathroom",
};

/** Acronyms and brand spellings kept as written when a label is sentence-cased. */
const KEEP_CASE = /^(?:[A-Z0-9]+|WiFi)$/;

/**
 * Display label for an amenity. Catalogue values use `AMENITY_LABELS`. Older
 * listings can carry labels an owner typed; those are sentence-cased the same
 * way, keeping acronyms ("Smart TV") and anything typed in lower case.
 */
export function amenityLabel(name: string): string {
  if (Object.hasOwn(AMENITY_LABELS, name)) return AMENITY_LABELS[name as Amenity];
  let first = true;
  // "Wi-Fi", "Wi-fi", "Wifi" and "wifi" are all the catalogue's "WiFi".
  return name.replace(/\bwi-?fi\b/gi, "WiFi").replace(/[A-Za-z0-9]+/g, (word) => {
    const keep = first || KEEP_CASE.test(word);
    first = false;
    return keep ? word : word.charAt(0).toLowerCase() + word.slice(1);
  });
}

/** Display label for a property type ("Room" reads "Room for rent"). */
export function propertyTypeLabel(type: string): string {
  return type === "Room" ? "Room for rent" : type;
}
