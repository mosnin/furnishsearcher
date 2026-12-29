/**
 * Deterministic intent parser: a free-text request becomes Getaway search
 * filters, with no AI and no network.
 *
 *   "rustic winter cabin in Arizona under $2k, 2 beds, pets ok"
 *   -> { state: "AZ", propertyTypes: ["Cabin"], tags: ["rustic", "winter"],
 *        maxPrice: 2000, bedrooms: 2, petFriendly: true }
 *
 * It runs the same in the browser and inside Convex. Words it cannot map stay
 * in `text`, which search matches against each listing's indexed text. The AI
 * interpretation on /search/guided stays an optional refinement on top.
 */
import { TOP_CITIES } from "./cities";
import { COUNTRY_ALIASES, REGIONS, US_STATES, foldPlace, normalizeState } from "./locations";
import { DESTINATION_AREAS } from "./destination-areas";
import {
  AMENITIES,
  PROPERTY_TYPES,
  amenityLabel,
  propertyTypeLabel,
  type PropertyType,
} from "./search-options";
import {
  MAX_SEARCH_TAGS,
  PROPERTY_TYPE_SYNONYMS,
  TAGS,
  TAG_BY_ID,
  phraseRe,
} from "./taxonomy";
import type { SearchFilters } from "./search";

export const MAX_INTENT_QUERY = 300;
export const MAX_SEARCH_TEXT_QUERY = 200;

export type SearchIntent = SearchFilters & {
  /** The query as typed (trimmed, capped). */
  raw: string;
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  a: 1,
  an: 1,
  single: 1,
  couple: 2,
};

const CITY_ALIASES: Record<string, { city: string; state: string }> = {
  cdmx: { city: "Mexico City", state: "Mexico" },
  "ciudad de mexico": { city: "Mexico City", state: "Mexico" },
  lisboa: { city: "Lisbon", state: "Portugal" },
  rio: { city: "Rio de Janeiro", state: "Brazil" },
  "rio de janeiro": { city: "Rio de Janeiro", state: "Brazil" },
  "sao paulo": { city: "São Paulo", state: "Brazil" },
  "buenos aires": { city: "Buenos Aires", state: "Argentina" },
  "kyoto": { city: "Kyoto", state: "Japan" },
  nyc: { city: "New York", state: "NY" },
  "new york city": { city: "New York", state: "NY" },
  manhattan: { city: "New York", state: "NY" },
  brooklyn: { city: "New York", state: "NY" },
  sf: { city: "San Francisco", state: "CA" },
  "san fran": { city: "San Francisco", state: "CA" },
  "bay area": { city: "San Francisco", state: "CA" },
  la: { city: "Los Angeles", state: "CA" },
  "l.a.": { city: "Los Angeles", state: "CA" },
  dc: { city: "Washington", state: "DC" },
  "washington dc": { city: "Washington", state: "DC" },
  "washington d.c.": { city: "Washington", state: "DC" },
  philly: { city: "Philadelphia", state: "PA" },
  vegas: { city: "Las Vegas", state: "NV" },
  nola: { city: "New Orleans", state: "LA" },
  "st louis": { city: "Saint Louis", state: "MO" },
  "st. louis": { city: "Saint Louis", state: "MO" },
};

/** Phrases that map onto Getaway amenities instead of tags. */
const AMENITY_PHRASES: { phrase: string; amenity: (typeof AMENITIES)[number] }[] = [
  ...["wifi", "wi-fi", "fast wifi", "internet", "high speed internet", "high-speed internet", "fiber"].map(
    (phrase) => ({ phrase, amenity: "WiFi" as const }),
  ),
  ...["washer", "dryer", "washer/dryer", "washer and dryer", "in-unit laundry", "in unit laundry", "laundry"].map(
    (phrase) => ({ phrase, amenity: "Washer/Dryer" as const }),
  ),
  ...["air conditioning", "a/c", "central air"].map((phrase) => ({ phrase, amenity: "Air Conditioning" as const })),
  ...["pool", "swimming pool"].map((phrase) => ({ phrase, amenity: "Pool" as const })),
  ...["gym", "fitness center", "fitness room"].map((phrase) => ({ phrase, amenity: "Gym" as const })),
  ...["dishwasher"].map((phrase) => ({ phrase, amenity: "Dishwasher" as const })),
  ...["balcony"].map((phrase) => ({ phrase, amenity: "Balcony" as const })),
  ...["elevator"].map((phrase) => ({ phrase, amenity: "Elevator" as const })),
  ...["doorman", "concierge"].map((phrase) => ({ phrase, amenity: "Doorman" as const })),
  ...["workspace", "dedicated workspace", "desk", "home office", "office"].map((phrase) => ({
    phrase,
    amenity: "Dedicated Workspace" as const,
  })),
  ...["wheelchair", "wheelchair accessible", "ada"].map((phrase) => ({
    phrase,
    amenity: "Wheelchair Accessible" as const,
  })),
  ...["step free", "step-free", "no stairs"].map((phrase) => ({ phrase, amenity: "Step-free Entry" as const })),
].sort((a, b) => b.phrase.length - a.phrase.length);

const STOPWORDS = new Set(
  (
    "a an the in at on of for to from with within near around by and or but is are be " +
    "i im i'm me my we our us want wants looking look find need needs show give get " +
    "some any something somewhere place places spot rental rentals rent renting " +
    "furnished monthly mid midterm mid-term term long short stay stays staying lease " +
    "please that which who has have having it its this these those there mentioning mentions " +
    "nice great beautiful lovely good best perfect amazing really very super " +
    "feel vibe aesthetic aesthetics style styled fully furnished featuring decor design finishes " +
    "bed beds bath baths per mo month months week weeks " +
    "+ - $ / , . ok okay allowed welcome friendly included"
  ).split(/\s+/),
);

function toNumber(raw: string, kSuffix?: string): number | undefined {
  const lower = raw.toLowerCase();
  const n = NUMBER_WORDS[lower] ?? Number(lower.replace(/,/g, ""));
  if (!Number.isFinite(n)) return undefined;
  return kSuffix ? Math.round(n * 1000) : n;
}

/** Remove the first match of `re` from `s`; returns the match and the rest. */
function take(s: string, re: RegExp): [RegExpMatchArray | null, string] {
  const m = s.match(re);
  if (!m || m.index === undefined) return [null, s];
  return [m, s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)];
}

/** "no", "not", "without" (and up to two words between) right before a mention. */
const NEGATION = /(?<![a-z0-9])(?:no|not|without|non|nor)[\s-]+(?:[a-z']+[\s-]+){0,2}$/i;

/**
 * Like `take`, for a feature the traveler may ask for or rule out: returns the
 * first mention that is not negated ("no pets", "without a pool", "not pet
 * friendly" do not count). Every mention is removed, a negated one with its
 * negation words, so neither becomes free text.
 */
function takeWanted(s: string, re: RegExp): [RegExpMatchArray | null, string] {
  const all = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let wanted: RegExpMatchArray | null = null;
  let rest = "";
  let last = 0;
  for (const m of s.matchAll(all)) {
    const index = m.index ?? 0;
    if (index < last) continue;
    const negation = s.slice(last, index).match(NEGATION);
    if (!negation && !wanted) wanted = m;
    rest += s.slice(last, negation ? index - negation[0].length : index) + " ";
    last = index + m[0].length;
  }
  return [wanted, rest + s.slice(last)];
}

// Longest phrases first: "west virginia" before "virginia", "log cabin"
// before "cabin", "work from home" before "home".
const byLength = <T extends { phrase: string }>(list: T[]) =>
  list.sort((a, b) => b.phrase.length - a.phrase.length);
const STATE_PHRASES = byLength(
  [
    ...Object.entries(REGIONS).map(([code, name]) => ({ phrase: foldPlace(name), code })),
    ...Object.entries(COUNTRY_ALIASES).map(([phrase, code]) => ({ phrase, code })),
  ],
);
const CITY_PHRASES = byLength(
  TOP_CITIES.map((c) => ({
    phrase: foldPlace(c.name),
    city: c.name,
    state: c.stateCode,
  })),
);
const ALIAS_PHRASES = byLength(
  Object.entries(CITY_ALIASES).map(([phrase, place]) => ({ phrase, ...place })),
);
// Compile the gazetteer once. A keystroke should not construct hundreds
// of regular expressions as the city catalog expands.
const STATES_INDEX = STATE_PHRASES.map(place => ({ ...place, re: phraseRe(place.phrase) }));
const CITIES_INDEX = [...ALIAS_PHRASES, ...CITY_PHRASES].map(place => ({
  ...place, re: US_STATES[place.state] ? cityRe(place.phrase, place.state) : phraseRe(place.phrase),
}));
const TAG_PHRASES = byLength(
  TAGS.flatMap((t) => t.synonyms.map((phrase) => ({ phrase, id: t.id }))),
);
const TYPE_PHRASES = byLength(
  PROPERTY_TYPES.flatMap((type) =>
    PROPERTY_TYPE_SYNONYMS[type].map((phrase) => ({ phrase, type })),
  ),
);

/**
 * A city phrase plus its own state code written right after it in lowercase
 * ("austin tx", "austin, tx"), so the code is read as the place and does not
 * stay behind as a free word that every listing must mention.
 */
function cityRe(phrase: string, state: string) {
  const city = phraseRe(phrase).source.replace(/\(\?!\[a-z0-9\]\)$/, "");
  return new RegExp(
    `${city}(?:\\s*,?\\s*${state.toLowerCase()})?(?![a-z0-9])`,
    "i",
  );
}

const MONEY = String.raw`\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?`;

export function parseIntent(query: string): SearchIntent {
  const raw = (query ?? "").trim().replace(/\s+/g, " ").slice(0, MAX_INTENT_QUERY);
  const intent: SearchIntent = { raw };
  if (!raw) return intent;

  // Uppercase two-letter state codes ("Bend OR", "Phoenix, AZ") from the
  // original casing, so lowercase words like "or" and "in" never count.
  const upperCodes = raw.match(/\b[A-Z]{2}\b/g) ?? [];

  let s =
    " " + raw.toLowerCase().replace(/[“”"’]/g, "'").replace(/\s+/g, " ") + " ";
  let m: RegExpMatchArray | null;

  // Read monthly budgets with or without a space, including "$3,500/mo".
  s = s.replace(/\/\s*(?:months?|mo)\b/g, " ");
  // Price
  [m, s] = take(
    s,
    new RegExp(`(?:between|from)\\s*${MONEY}\\s*(?:and|to|-)\\s*${MONEY}`, "i"),
  );
  if (m) {
    intent.minPrice = toNumber(m[1], m[2]);
    intent.maxPrice = toNumber(m[3], m[4]);
  }
  if (intent.maxPrice === undefined) {
    [m, s] = take(
      s,
      /\$\s*(\d[\d,]*)\s*(k)?\s*(?:-|to)\s*\$?\s*(\d[\d,]*)\s*(k)?/i,
    );
    if (m) {
      intent.minPrice = toNumber(m[1], m[2]);
      intent.maxPrice = toNumber(m[3], m[4]);
    }
  }
  if (intent.maxPrice === undefined) {
    [m, s] = take(
      s,
      new RegExp(
        `(?:under|below|less than|max(?:imum)?|up to|no more than|cheaper than|budget(?: of| is)?|<)\\s*${MONEY}(?!\\s*(?:bed|br|bd|bath|ba|month|week|mo\\b|guest|people|person|adult|traveler|traveller|night|day))`,
        "i",
      ),
    );
    if (m) intent.maxPrice = toNumber(m[1], m[2]);
  }
  [m, s] = take(
    s,
    /(?:over|above|more than|at least|min(?:imum)?|>)\s*\$\s*(\d[\d,]*)\s*(k)?/i,
  );
  if (m) intent.minPrice = toNumber(m[1], m[2]);
  if (intent.maxPrice === undefined) {
    // A bare "$2,000" or "2k/mo" is a budget ceiling.
    [m, s] = take(
      s,
      /\$\s*(\d[\d,]*)\s*(k)?(?:\s*(?:\/|per|a)\s*(?:mo|month))?|(?<![a-z0-9])(\d+(?:\.\d+)?)\s*(k)(?:\s*(?:\/|per|a)\s*(?:mo|month))?(?![a-z0-9])/i,
    );
    if (m)
      intent.maxPrice = m[1] ? toNumber(m[1], m[2]) : toNumber(m[3], m[4]);
  }
  for (const [re, sort] of [
    [/\b(?:cheap|cheapest|affordable|inexpensive|low cost|low-cost)\b/i, "price_asc"],
    [/\b(?:newest|new listings?|just listed)\b/i, "newest"],
  ] as const) {
    [m, s] = take(s, re);
    if (m && !intent.sort) intent.sort = sort;
  }

  // Rooms (minimums)
  [m, s] = take(
    s,
    /(?<![a-z0-9])(\d+|one|two|three|four|five|six)\s*\+?\s*(?:-\s*)?(?:bed(?:room)?s?|br|bd|bdrms?)(?![a-z])/i,
  );
  if (m) intent.bedrooms = toNumber(m[1]);
  [m, s] = take(
    s,
    /(?<![a-z0-9])(\d+(?:\.5)?|one|two|three|four)\s*\+?\s*(?:-\s*)?(?:bath(?:room)?s?|ba)(?![a-z])/i,
  );
  if (m) intent.bathrooms = toNumber(m[1]);
  [m, s] = take(
    s,
    /(?:for\s+)?(?<![a-z0-9])(\d+|one|two|three|four|five|six|seven|eight)\s*(?:guests?|people|persons|adults)(?![a-z])/i,
  );
  if (m) intent.occupants = toNumber(m[1]);

  // A stay length ("3 months") needs dates to filter, which the When panel
  // collects. Consume it so it does not become free text.
  [m, s] = take(
    s,
    /(?<![a-z0-9])(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an|couple(?: of)?)\s*(?:-\s*)?(?:month|week)s?(?![a-z])/i,
  );

  // Yes/no preferences
  [m, s] = takeWanted(
    s,
    /(?<![a-z])(?:pets?[\s-]*(?:friendly|ok|okay|allowed|welcome)|(?:dog|cat|pet)s?[\s-]friendly|with (?:my |our |a )?(?:dog|cat|pet|puppy)s?|allows? (?:dog|cat|pet)s?|(?:dog|cat)s? (?:ok|allowed|welcome))(?![a-z])/i,
  );
  if (m) intent.petFriendly = true;
  [m, s] = takeWanted(
    s,
    /(?<![a-z])(?:(?:all )?utilities (?:included|paid)|bills included|all bills paid|all[\s-]inclusive)(?![a-z])/i,
  );
  if (m) intent.utilitiesIncluded = true;
  [m, s] = takeWanted(
    s,
    /(?<![a-z])(?:(?:free|with|includes?|included) parking|parking (?:included|spot|space))(?![a-z])/i,
  );
  if (m) intent.parkingIncluded = true;

  // Recognize multi-word place names before their individual parts.
  const regionTags: string[] = [];
  s = " " + foldPlace(s) + " ";
  for (const area of DESTINATION_AREAS) {
    for (const alias of [area.label, ...area.aliases]) {
      const re = phraseRe(foldPlace(alias));
      if (re.test(s)) {
        s = s.replace(re, " ");
        if (!regionTags.includes(area.id)) regionTags.push(area.id);
      }
    }
  }
  for (const c of CITIES_INDEX) {
    if (c.phrase === "la" && /,\s*la\b/i.test(raw)) continue;
    if (c.phrase === "washington") continue;
    // Common adjectives should only be places when clearly used as such.
    if (["nice", "split"].includes(c.phrase) && !new RegExp("(?:^|in |near |, )" + c.phrase + "(?:$|,| in )", "i").test(raw)) continue;
    if (!c.re.test(s)) continue;
    s = s.replace(c.re, " ");
    intent.city = c.city;
    intent.state = c.state;
    break;
  }
  // An explicit region wins over a city's usual region.
  const unitedStates = /\b(?:united states(?: of america)?|usa)\b/.test(s);
  if (unitedStates) s = s.replace(/\b(?:united states(?: of america)?|usa)\b/g, " ");
  let explicitState = false;
  for (const st of STATES_INDEX) {
    if (!st.re.test(s)) continue;
    s = s.replace(st.re, " ").replace(/(?<![a-z])state(?![a-z])/, " ");
    intent.state = st.code;
    explicitState = true;
    break;
  }
  if (!explicitState)
    for (const code of upperCodes) {
      if (!US_STATES[code]) continue;
      s = s.replace(phraseRe(code.toLowerCase()), " ");
      intent.state = code;
      explicitState = true;
      break;
    }
  if (!intent.state) {
    // A lowercase code only at the very end ("house near the beach, ca").
    [m, s] = take(s, /,\s*([a-z]{2})\s*$/);
    if (m && US_STATES[m[1].toUpperCase()]) intent.state = m[1].toUpperCase();
  }

  // Amenities, then tags, then property types: "work from home" must be read
  // as a tag before "home" can be read as a house.
  const amenities: string[] = [];
  for (const { phrase, amenity } of AMENITY_PHRASES) {
    [m, s] = takeWanted(s, phraseRe(phrase, "gi"));
    if (m && !amenities.includes(amenity)) amenities.push(amenity);
  }
  if (amenities.length) intent.amenities = amenities;

  const tags: string[] = regionTags;
  for (const { phrase, id } of TAG_PHRASES) {
    [m, s] = takeWanted(s, phraseRe(phrase, "gi"));
    if (m && !tags.includes(id)) tags.push(id);
  }
  for (const area of DESTINATION_AREAS) {
    if (!tags.includes(area.id)) continue;
    intent.state ??= area.region;
    if (intent.state === area.region && area.parent) intent.city ??= area.parent;
  }
  if (unitedStates && !intent.state) intent.location = "United States";
  if (tags.length) intent.tags = tags.slice(0, MAX_SEARCH_TAGS);

  const types: PropertyType[] = [];
  for (const { phrase, type } of TYPE_PHRASES) {
    const re = phraseRe(phrase, "gi");
    if (re.test(s)) {
      s = s.replace(re, " ");
      if (!types.includes(type)) types.push(type);
    }
  }
  if (types.length) intent.propertyTypes = types;

  const text = s
    .split(/[\s,.;:!?()]+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .join(" ")
    .trim()
    .slice(0, MAX_SEARCH_TEXT_QUERY);
  if (text) intent.text = text;
  return intent;
}

/** The filter part of an intent, without the raw query. */
export function intentFilters(intent: SearchIntent): SearchFilters {
  const { raw: _raw, ...filters } = intent;
  return filters;
}

/** True when the query named anything besides a place. */
export function hasIntent(filters: SearchFilters): boolean {
  return Boolean(
    filters.propertyTypes?.length ||
      filters.tags?.length ||
      filters.amenities?.length ||
      filters.text ||
      filters.minPrice !== undefined ||
      filters.maxPrice !== undefined ||
      filters.bedrooms !== undefined ||
      filters.bathrooms !== undefined ||
      filters.occupants !== undefined ||
      filters.petFriendly !== undefined ||
      filters.utilitiesIncluded !== undefined ||
      filters.parkingIncluded !== undefined,
  );
}

const money = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);

export type IntentChip = { key: string; label: string };

/** Removable chips for the search criteria a person can drop one by one. */
export function intentChips(f: SearchFilters): IntentChip[] {
  const chips: IntentChip[] = [];
  const place = f.city
    ? `${f.city}${f.state ? `, ${f.state}` : ""}`
    : f.state
      ? (US_STATES[normalizeState(f.state)] ?? f.state)
      : f.location;
  if (place) chips.push({ key: "place", label: place });
  for (const type of f.propertyTypes ?? [])
    chips.push({
      key: `type:${type}`,
      label: propertyTypeLabel(type),
    });
  for (const id of f.tags ?? [])
    chips.push({ key: `tag:${id}`, label: TAG_BY_ID[id]?.label ?? id });
  for (const amenity of f.amenities ?? [])
    chips.push({ key: `amenity:${amenity}`, label: amenityLabel(amenity) });
  if (f.minPrice !== undefined && f.maxPrice !== undefined)
    chips.push({
      key: "price",
      label: `${money(f.minPrice)}–${money(f.maxPrice)} / month`,
    });
  else if (f.maxPrice !== undefined)
    chips.push({ key: "price", label: `Up to ${money(f.maxPrice)} / month` });
  else if (f.minPrice !== undefined)
    chips.push({ key: "price", label: `From ${money(f.minPrice)} / month` });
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
  for (const [key, yes, no] of [
    ["petFriendly", "Pet friendly", "No pets"],
    ["utilitiesIncluded", "Utilities included", "Utilities not included"],
    ["parkingIncluded", "Parking included", "No parking"],
  ] as const)
    if (f[key] !== undefined) chips.push({ key, label: f[key] ? yes : no });
  if (f.text) chips.push({ key: "text", label: `“${f.text}”` });
  return chips;
}

/** Drop one chip's criterion. */
export function removeChip(f: SearchFilters, key: string): SearchFilters {
  const next: SearchFilters = { ...f };
  const [kind, value] = key.includes(":")
    ? [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)]
    : [key, ""];
  if (kind === "place") {
    delete next.city;
    delete next.state;
    delete next.location;
  } else if (kind === "type") {
    next.propertyTypes = f.propertyTypes?.filter((t) => t !== value);
    delete next.propertyType;
  } else if (kind === "tag") next.tags = f.tags?.filter((t) => t !== value);
  else if (kind === "amenity")
    next.amenities = f.amenities?.filter((a) => a !== value);
  else if (kind === "price") {
    delete next.minPrice;
    delete next.maxPrice;
  } else if (
    kind === "bedrooms" ||
    kind === "bathrooms" ||
    kind === "petFriendly" ||
    kind === "utilitiesIncluded" ||
    kind === "parkingIncluded" ||
    kind === "text"
  )
    delete next[kind];
  for (const list of ["propertyTypes", "tags", "amenities"] as const)
    if (next[list] && !next[list]!.length) delete next[list];
  return next;
}

/**
 * A short sentence for the search pill that parses back to the same place,
 * type and tags: { state: "AZ", propertyTypes: ["Cabin"], tags: ["rustic",
 * "winter"] } reads "Rustic winter cabin in Arizona".
 */
export function describeIntent(f: SearchFilters): string {
  const place = f.city
    ? [f.city, f.state].filter(Boolean).join(", ")
    : f.state
      ? (US_STATES[normalizeState(f.state)] ?? f.state)
      : (f.location ?? "");
  const words = [
    ...(f.tags ?? []).map((id) => TAG_BY_ID[id]?.label.toLowerCase() ?? id),
    ...(f.propertyTypes ?? []).map((t) =>
      t === "Room" ? "room for rent" : t.toLowerCase(),
    ),
  ];
  const head = words.join(" ");
  let sentence = head ? (place ? `${head} in ${place}` : head) : place;
  // Free words read as what the listing mentions, after the place.
  if (f.text)
    sentence = sentence
      ? `${sentence}, mentioning “${f.text}”`
      : `Mentioning “${f.text}”`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}
