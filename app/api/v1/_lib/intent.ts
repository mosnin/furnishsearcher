import { normalizeSearch, type SearchFilters } from "@/lib/search";
import { AMENITIES, PROPERTY_TYPES } from "@/lib/search-options";
import { TOP_CITIES } from "@/lib/cities";
import { US_STATES, normalizeState } from "@/lib/locations";

/**
 * Thin, deterministic adapter from free text to Globe's search filters for the
 * agent API. Area A owns the product parser (`lib/intent.ts`, not in this tree
 * yet); once it lands, `parseIntent` below should delegate to it so the API and
 * the search pill read text the same way. Until then this reads only what it can
 * read unambiguously and reports nothing it guessed.
 */
export type IntentChip = { key: keyof SearchFilters; label: string };
export type Intent = { filters: SearchFilters; chips: IntentChip[] };

const money = (text: string) => {
  const value = Number(text.replace(/[$,\s]/g, "").replace(/k$/i, "000"));
  return Number.isFinite(value) ? value : undefined;
};
const AMOUNT = String.raw`\$?\s?(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?k?)`;

const AMENITY_WORDS: [RegExp, (typeof AMENITIES)[number]][] = [
  [/\bwi-?fi\b|\binternet\b/i, "WiFi"],
  [/\bwasher\b|\bdryer\b|\blaundry\b/i, "Washer/Dryer"],
  [/\bair ?condition(ing|ed)?\b|\ba\/c\b/i, "Air Conditioning"],
  [/\bheating\b/i, "Heating"],
  [/\bkitchen\b/i, "Kitchen"],
  [/\bgym\b|\bfitness\b/i, "Gym"],
  [/\bpool\b/i, "Pool"],
  [/\bdishwasher\b/i, "Dishwasher"],
  [/\btv\b|\btelevision\b/i, "TV"],
  [/\bbalcony\b/i, "Balcony"],
  [/\belevator\b/i, "Elevator"],
  [/\bdoorman\b/i, "Doorman"],
  [/\bworkspace\b|\bdesk\b/i, "Dedicated Workspace"],
  [/\bstep-?free\b/i, "Step-free Entry"],
  [/\bwheelchair\b/i, "Wheelchair Accessible"],
];

function findLocation(text: string): { city?: string; state?: string } {
  // "in Austin, TX" / "near Denver Colorado": an explicit city and state.
  const pair = text.match(
    /\b(?:in|near|around|at)\s+([a-z][a-z .'-]{1,40}?),?\s+([a-z]{2}|[a-z]+(?: [a-z]+)?)\b(?=[\s,.;]|$)/i,
  );
  if (pair) {
    const state = normalizeState(pair[2]);
    if (US_STATES[state]) return { city: titleCase(pair[1].trim()), state };
  }
  // A known city named anywhere in the text (longest names first).
  const lower = ` ${text.toLowerCase()} `;
  const city = [...TOP_CITIES]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) =>
      new RegExp(
        `[^a-z]${c.name.toLowerCase().replace(/[.]/g, "\\.")}[^a-z]`,
      ).test(lower),
    );
  return city ? { city: city.name, state: city.stateCode } : {};
}

const titleCase = (value: string) =>
  value.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

/** Words that, just before a feature, mean the traveler does not want it. */
const NEGATION = /\b(?:no|not|without|non|nor)[- ](?:\w+[- ]){0,2}$/i;

/**
 * Whether the text asks for a feature: some mention of it is not negated
 * ("no pets", "without parking", "not pet friendly" do not count).
 */
function wants(text: string, pattern: RegExp): boolean {
  const global = new RegExp(pattern.source, pattern.flags.replace("g", "") + "g");
  for (const match of text.matchAll(global))
    if (!NEGATION.test(text.slice(0, match.index))) return true;
  return false;
}

/** Parses a stay description. Invalid combinations are dropped, never thrown. */
export function parseIntent(text: string): Intent {
  const q = text.replace(/\s+/g, " ").trim();
  const input: SearchFilters = {};

  Object.assign(input, findLocation(q));

  const range = q.match(new RegExp(`${AMOUNT}\\s?(?:-|to)\\s?${AMOUNT}`, "i"));
  const max = q.match(
    new RegExp(
      `\\b(?:under|below|max(?:imum)?|less than|up to|at most|<)\\s?${AMOUNT}`,
      "i",
    ),
  );
  const min = q.match(
    new RegExp(
      `\\b(?:over|above|min(?:imum)?|more than|at least|from|>)\\s?${AMOUNT}`,
      "i",
    ),
  );
  // A bare number is a price only with a "$" or when it is plausibly rent
  // ("under 2500"), never "max 2 guests".
  const price = (match: RegExpMatchArray | null, index = 1) => {
    if (!match) return undefined;
    const value = money(match[index]);
    return value !== undefined && (/\$|\dk\b/i.test(match[0]) || value >= 300)
      ? value
      : undefined;
  };
  if (range && /\$|\dk\b/i.test(range[0])) {
    input.minPrice = price(range, 1);
    input.maxPrice = price(range, 2);
  } else {
    input.maxPrice = price(max);
    input.minPrice = price(min);
  }
  if (input.minPrice === undefined) delete input.minPrice;
  if (input.maxPrice === undefined) delete input.maxPrice;

  const beds = q.match(/\b(\d{1,2})\s?(?:-|\s)?(?:bed(?:room)?s?|br|bd)\b/i);
  if (beds) input.bedrooms = Number(beds[1]);
  const baths = q.match(
    /\b(\d{1,2}(?:\.5)?)\s?(?:-|\s)?(?:bath(?:room)?s?|ba)\b/i,
  );
  if (baths) input.bathrooms = Number(baths[1]);
  const people = q.match(
    /\b(?:for\s)?(\d{1,2})\s(?:people|persons|guests|adults|travell?ers|occupants)\b/i,
  );
  if (people) input.occupants = Number(people[1]);

  const types = PROPERTY_TYPES.filter((type) =>
    new RegExp(`\\b${type}s?\\b`, "i").test(q),
  );
  if (types.length) input.propertyTypes = types;

  if (wants(q, /\bpets?\b|\bdogs?\b|\bcats?\b|pet[- ]friendly/i))
    input.petFriendly = true;
  if (wants(q, /\bparking\b|\bgarage\b/i)) input.parkingIncluded = true;
  if (wants(q, /\butilities\b|\bbills included\b/i))
    input.utilitiesIncluded = true;
  const amenities = AMENITY_WORDS.filter(([pattern]) => wants(q, pattern)).map(
    ([, amenity]) => amenity,
  );
  if (amenities.length) input.amenities = [...new Set(amenities)];

  const filters = safeNormalize(input);
  return { filters, chips: chipsFor(filters) };
}

/** Drops whichever filters make the combination invalid instead of failing. */
function safeNormalize(input: SearchFilters): SearchFilters {
  try {
    return normalizeSearch(input);
  } catch {
    const { minPrice: _min, maxPrice: _max, ...rest } = input;
    try {
      return normalizeSearch(rest);
    } catch {
      return normalizeSearch({});
    }
  }
}

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

export function chipsFor(f: SearchFilters): IntentChip[] {
  const chips: IntentChip[] = [];
  if (f.city)
    chips.push({
      key: "city",
      label: f.state ? `${f.city}, ${f.state}` : f.city,
    });
  else if (f.location) chips.push({ key: "location", label: f.location });
  if (f.minPrice !== undefined && f.maxPrice !== undefined)
    chips.push({
      key: "maxPrice",
      label: `${usd(f.minPrice)} to ${usd(f.maxPrice)} per month`,
    });
  else if (f.maxPrice !== undefined)
    chips.push({
      key: "maxPrice",
      label: `Up to ${usd(f.maxPrice)} per month`,
    });
  else if (f.minPrice !== undefined)
    chips.push({ key: "minPrice", label: `From ${usd(f.minPrice)} per month` });
  if (f.bedrooms !== undefined)
    chips.push({
      key: "bedrooms",
      label: `${f.bedrooms}+ ${f.bedrooms === 1 ? "bedroom" : "bedrooms"}`,
    });
  if (f.bathrooms !== undefined)
    chips.push({
      key: "bathrooms",
      label: `${f.bathrooms}+ ${f.bathrooms === 1 ? "bathroom" : "bathrooms"}`,
    });
  if (f.occupants !== undefined)
    chips.push({
      key: "occupants",
      label: `${f.occupants} ${f.occupants === 1 ? "guest" : "guests"}`,
    });
  for (const type of f.propertyTypes ?? [])
    chips.push({ key: "propertyTypes", label: type });
  if (f.petFriendly) chips.push({ key: "petFriendly", label: "Pet friendly" });
  if (f.parkingIncluded)
    chips.push({ key: "parkingIncluded", label: "Parking included" });
  if (f.utilitiesIncluded)
    chips.push({ key: "utilitiesIncluded", label: "Utilities included" });
  for (const amenity of f.amenities ?? [])
    chips.push({ key: "amenities", label: amenity });
  return chips;
}
