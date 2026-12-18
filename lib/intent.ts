/**
 * Intent parser: turns a natural-language query into structured search filters.
 *
 *   "rustic winter cabin in Arizona under $2k, 2 beds, pets ok"
 *   -> { state: "AZ", propertyType: "Cabin", tags: ["style:rustic","season:winter"],
 *        maxPrice: 2000, bedrooms: 2, petFriendly: true, text: "" }
 *
 * Deterministic and dependency-free so it runs identically in the browser,
 * in server components, in API routes and inside Convex functions. The
 * `parseIntent` signature is the seam for a future LLM-backed parser.
 */

import { TOP_CITIES } from "./cities";
import {
  PROPERTY_TYPES,
  PROPERTY_TYPE_SYNONYMS,
  TAGS,
  TAG_BY_ID,
  US_STATES,
  normalizeState,
  stateName,
  type PropertyType,
} from "./taxonomy";

export interface SearchIntent {
  /** Original query. */
  raw: string;
  /** Words left over after structured extraction; used for full-text search. */
  text: string;
  city?: string;
  /** Two-letter state code. */
  state?: string;
  propertyType?: PropertyType;
  tags: string[];
  minPrice?: number;
  maxPrice?: number;
  /** Minimum bedrooms. 0 means studio. */
  bedrooms?: number;
  /** Minimum bathrooms. */
  bathrooms?: number;
  petFriendly?: boolean;
  utilitiesIncluded?: boolean;
  parkingIncluded?: boolean;
  /** Desired stay length in months. */
  stayMonths?: number;
  sort?: "price_asc" | "price_desc" | "newest";
}

export interface IntentChip {
  key: keyof SearchIntent | `tag:${string}`;
  label: string;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, a: 1, an: 1, single: 1, couple: 2,
};

const CITY_ALIASES: Record<string, { city: string; state: string }> = {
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
  atl: { city: "Atlanta", state: "GA" },
  chi: { city: "Chicago", state: "IL" },
  "st louis": { city: "Saint Louis", state: "MO" },
  "st. louis": { city: "Saint Louis", state: "MO" },
};

const STOPWORDS = new Set(
  (
    "a an the in at on of for to from with within near around by and or but is are be " +
    "i im i'm me my we our us want wants looking look find need needs show give get " +
    "some any something somewhere place places spot rental rentals rent renting " +
    "furnished monthly mid midterm mid-term term long short stay stays staying lease " +
    "please that which who has have having it its this these those there " +
    "nice great beautiful lovely good best perfect amazing really very super " +
    "bed beds bath baths per mo month months week weeks " +
    "+ - $ / , . ok okay allowed welcome friendly included"
  ).split(/\s+/)
);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const phraseRe = (phrase: string) =>
  new RegExp(`(?<![a-z0-9])${escapeRe(phrase)}(?![a-z0-9])`, "i");

function toNumber(raw: string, kSuffix?: string): number | undefined {
  const lower = raw.toLowerCase();
  const n = NUMBER_WORDS[lower] ?? Number(lower.replace(/,/g, ""));
  if (!Number.isFinite(n)) return undefined;
  return kSuffix ? Math.round(n * 1000) : n;
}

/** Remove the first match of `re` from `s`, returning the match and the new string. */
function take(s: string, re: RegExp): [RegExpMatchArray | null, string] {
  const m = s.match(re);
  if (!m || m.index === undefined) return [null, s];
  return [m, s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)];
}

// Longest phrases first so "west virginia" wins over "virginia",
// "log cabin" over "cabin", "work from home" over "home".
const STATE_PHRASES = Object.entries(US_STATES)
  .map(([code, name]) => ({ phrase: name.toLowerCase(), code }))
  .sort((a, b) => b.phrase.length - a.phrase.length);

const CITY_PHRASES = TOP_CITIES.map((c) => ({
  phrase: c.name.toLowerCase(),
  city: c.name,
  state: c.stateCode,
})).sort((a, b) => b.phrase.length - a.phrase.length);

const TAG_PHRASES = TAGS.flatMap((tag) => tag.synonyms.map((phrase) => ({ phrase, id: tag.id })))
  .sort((a, b) => b.phrase.length - a.phrase.length);

const TYPE_PHRASES = PROPERTY_TYPES.flatMap((type) =>
  PROPERTY_TYPE_SYNONYMS[type].map((phrase) => ({ phrase, type }))
).sort((a, b) => b.phrase.length - a.phrase.length);

const MONEY = String.raw`\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?`;

export function parseIntent(query: string): SearchIntent {
  const raw = (query ?? "").slice(0, 300);
  const intent: SearchIntent = { raw, text: "", tags: [] };
  if (!raw.trim()) return intent;

  // Uppercase two-letter state codes ("Bend OR", "Phoenix, AZ") from original casing.
  const upperCodes = raw.match(/\b[A-Z]{2}\b/g) ?? [];

  let s = " " + raw.toLowerCase().replace(/[“”"’]/g, "'").replace(/\s+/g, " ") + " ";
  let m: RegExpMatchArray | null;

  // ---- Price ------------------------------------------------------------
  [m, s] = take(s, new RegExp(`(?:between|from)\\s*${MONEY}\\s*(?:and|to|-)\\s*${MONEY}`, "i"));
  if (m) {
    intent.minPrice = toNumber(m[1], m[2]);
    intent.maxPrice = toNumber(m[3], m[4]);
  }
  if (intent.maxPrice === undefined) {
    [m, s] = take(s, new RegExp(`\\$\\s*(\\d[\\d,]*)\\s*(k)?\\s*(?:-|to)\\s*\\$?\\s*(\\d[\\d,]*)\\s*(k)?`, "i"));
    if (m) {
      intent.minPrice = toNumber(m[1], m[2]);
      intent.maxPrice = toNumber(m[3], m[4]);
    }
  }
  if (intent.maxPrice === undefined) {
    [m, s] = take(
      s,
      new RegExp(`(?:under|below|less than|max(?:imum)?|up to|no more than|cheaper than|budget(?: of| is)?|<)\\s*${MONEY}(?!\\s*(?:bed|br|bd|bath|ba|month|week|mo\\b))`, "i")
    );
    if (m) intent.maxPrice = toNumber(m[1], m[2]);
  }
  [m, s] = take(
    s,
    new RegExp(`(?:over|above|more than|at least|min(?:imum)?|>)\\s*\\$\\s*(\\d[\\d,]*)\\s*(k)?`, "i")
  );
  if (m) intent.minPrice = toNumber(m[1], m[2]);
  if (intent.maxPrice === undefined) {
    // Bare "$2,000" or "2k/mo"
    [m, s] = take(s, /\$\s*(\d[\d,]*)\s*(k)?(?:\s*(?:\/|per|a)\s*(?:mo|month))?|(?<![a-z0-9])(\d+(?:\.\d+)?)\s*(k)(?:\s*(?:\/|per|a)\s*(?:mo|month))?(?![a-z0-9])/i);
    if (m) intent.maxPrice = m[1] ? toNumber(m[1], m[2]) : toNumber(m[3], m[4]);
  }
  for (const [re, sort] of [
    [/\b(?:cheap|cheapest|affordable|budget|inexpensive|low cost|low-cost)\b/i, "price_asc"],
    [/\b(?:newest|new listings?|just listed|recent)\b/i, "newest"],
  ] as const) {
    [m, s] = take(s, re);
    if (m && !intent.sort) intent.sort = sort;
  }

  // ---- Rooms ------------------------------------------------------------
  [m, s] = take(s, /(?<![a-z0-9])(\d+|one|two|three|four|five|six)\s*\+?\s*(?:-\s*)?(?:bed(?:room)?s?|br|bd|bdrms?)(?![a-z])/i);
  if (m) intent.bedrooms = toNumber(m[1]);
  [m, s] = take(s, /(?<![a-z0-9])(\d+(?:\.5)?|one|two|three|four)\s*\+?\s*(?:-\s*)?(?:bath(?:room)?s?|ba)(?![a-z])/i);
  if (m) intent.bathrooms = toNumber(m[1]);

  // ---- Stay length --------------------------------------------------------
  [m, s] = take(s, /(?<![a-z0-9])(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an|couple(?: of)?)\s*(?:-\s*)?(month|week)s?(?![a-z])/i);
  if (m) {
    const n = toNumber(m[1].replace(/ of$/, "")) ?? 1;
    intent.stayMonths = m[2].toLowerCase() === "week" ? Math.max(1, Math.ceil(n / 4)) : n;
  }

  // ---- Booleans -----------------------------------------------------------
  [m, s] = take(s, /(?<![a-z])(?:pets?[\s-]*(?:friendly|ok|okay|allowed|welcome)|(?:dog|cat|pet)s?[\s-]friendly|with (?:my |our |a )?(?:dog|cat|pet|puppy)s?|allows? (?:dog|cat|pet)s?|(?:dog|cat)s? (?:ok|allowed|welcome))(?![a-z])/i);
  if (m) intent.petFriendly = true;
  [m, s] = take(s, /(?<![a-z])(?:(?:all )?utilities (?:included|paid)|bills included|all bills paid|all[\s-]inclusive)(?![a-z])/i);
  if (m) intent.utilitiesIncluded = true;
  [m, s] = take(s, /(?<![a-z])(?:(?:free|with|includes?|included) parking|parking (?:included|spot|space))(?![a-z])/i);
  if (m) intent.parkingIncluded = true;

  // ---- Location -----------------------------------------------------------
  for (const [alias, loc] of Object.entries(CITY_ALIASES).sort((a, b) => b[0].length - a[0].length)) {
    // "la" is also Louisiana: only treat it as Los Angeles when not written "LA" after a comma.
    if (alias === "la" && /,\s*la\b/i.test(raw)) continue;
    const re = phraseRe(alias);
    if (re.test(s)) {
      s = s.replace(re, " ");
      intent.city = loc.city;
      intent.state = loc.state;
      break;
    }
  }
  if (!intent.city) {
    for (const c of CITY_PHRASES) {
      const re = phraseRe(c.phrase);
      // Bare "washington" means the state unless followed by dc.
      if (c.phrase === "washington") continue;
      if (re.test(s)) {
        s = s.replace(re, " ");
        intent.city = c.city;
        intent.state = c.state;
        break;
      }
    }
  }
  // An explicit state wins over the city's default state ("Portland Maine").
  for (const st of STATE_PHRASES) {
    const re = phraseRe(st.phrase);
    if (re.test(s)) {
      s = s.replace(re, " ");
      if (!intent.city || intent.state !== st.code) {
        if (intent.city && intent.state !== st.code) intent.city = undefined;
        intent.state = st.code;
      }
      s = s.replace(/(?<![a-z])state(?![a-z])/, " ");
      break;
    }
  }
  if (!intent.state) {
    for (const code of upperCodes) {
      if (US_STATES[code]) {
        intent.state = code;
        s = s.replace(phraseRe(code.toLowerCase()), " ");
        break;
      }
    }
  }
  if (!intent.state) {
    [m, s] = take(s, /,\s*([a-z]{2})(?![a-z])/);
    if (m && US_STATES[m[1].toUpperCase()]) intent.state = m[1].toUpperCase();
  }

  // ---- Tags (before property types so "work from home" beats "home") -----
  const tags: string[] = [];
  for (const { phrase, id } of TAG_PHRASES) {
    const re = phraseRe(phrase);
    if (re.test(s)) {
      s = s.replace(new RegExp(re.source, "gi"), " ");
      if (!tags.includes(id)) tags.push(id);
    }
  }
  intent.tags = tags;

  // ---- Property type ------------------------------------------------------
  for (const { phrase, type } of TYPE_PHRASES) {
    const re = phraseRe(phrase);
    if (re.test(s)) {
      s = s.replace(new RegExp(re.source, "gi"), " ");
      intent.propertyType ??= type;
    }
  }
  if (intent.propertyType === "Studio" && intent.bedrooms === undefined) intent.bedrooms = 0;

  // ---- Residual text ------------------------------------------------------
  intent.text = s
    .split(/[\s,.;:!?()]+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .join(" ")
    .trim();

  return intent;
}

/** True if the parser extracted anything beyond free text. */
export function hasStructure(intent: SearchIntent): boolean {
  return Boolean(
    intent.city || intent.state || intent.propertyType || intent.tags.length ||
      intent.minPrice !== undefined || intent.maxPrice !== undefined ||
      intent.bedrooms !== undefined || intent.bathrooms !== undefined ||
      intent.petFriendly || intent.utilitiesIncluded || intent.parkingIncluded ||
      intent.stayMonths !== undefined
  );
}

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

/** Human-readable chips for "We understood: ..." UI. */
export function intentChips(intent: SearchIntent): IntentChip[] {
  const chips: IntentChip[] = [];
  if (intent.city) chips.push({ key: "city", label: `${intent.city}${intent.state ? `, ${intent.state}` : ""}` });
  else if (intent.state) chips.push({ key: "state", label: stateName(intent.state) });
  if (intent.propertyType) chips.push({ key: "propertyType", label: intent.propertyType });
  for (const id of intent.tags) chips.push({ key: `tag:${id}`, label: TAG_BY_ID[id]?.label ?? id });
  if (intent.minPrice !== undefined && intent.maxPrice !== undefined)
    chips.push({ key: "maxPrice", label: `${money(intent.minPrice)}–${money(intent.maxPrice)}/mo` });
  else if (intent.maxPrice !== undefined) chips.push({ key: "maxPrice", label: `Under ${money(intent.maxPrice)}/mo` });
  else if (intent.minPrice !== undefined) chips.push({ key: "minPrice", label: `Over ${money(intent.minPrice)}/mo` });
  if (intent.bedrooms !== undefined)
    chips.push({ key: "bedrooms", label: intent.bedrooms === 0 ? "Studio+" : `${intent.bedrooms}+ bed` });
  if (intent.bathrooms !== undefined) chips.push({ key: "bathrooms", label: `${intent.bathrooms}+ bath` });
  if (intent.petFriendly) chips.push({ key: "petFriendly", label: "Pet friendly" });
  if (intent.utilitiesIncluded) chips.push({ key: "utilitiesIncluded", label: "Utilities included" });
  if (intent.parkingIncluded) chips.push({ key: "parkingIncluded", label: "Parking" });
  if (intent.stayMonths !== undefined)
    chips.push({ key: "stayMonths", label: `${intent.stayMonths} month${intent.stayMonths === 1 ? "" : "s"}` });
  if (intent.text) chips.push({ key: "text", label: `“${intent.text}”` });
  return chips;
}

/** Remove one interpreted facet, e.g. when the user dismisses a chip. */
export function removeChip(intent: SearchIntent, key: IntentChip["key"]): SearchIntent {
  const next: SearchIntent = { ...intent, tags: [...intent.tags] };
  if (typeof key === "string" && key.startsWith("tag:")) {
    next.tags = next.tags.filter((t) => t !== key.slice(4));
    return next;
  }
  switch (key) {
    case "city": next.city = undefined; next.state = undefined; break;
    case "maxPrice": next.maxPrice = undefined; next.minPrice = undefined; break;
    case "text": next.text = ""; break;
    default: (next as unknown as Record<string, unknown>)[key as string] = undefined;
  }
  return next;
}

/** Serialize the structured part of an intent to URL search params. */
export function intentToParams(intent: SearchIntent): URLSearchParams {
  const p = new URLSearchParams();
  if (intent.raw) p.set("q", intent.raw);
  if (intent.city) p.set("city", intent.city);
  if (intent.state) p.set("state", intent.state);
  if (intent.propertyType) p.set("type", intent.propertyType);
  if (intent.tags.length) p.set("tags", intent.tags.join(","));
  if (intent.minPrice !== undefined) p.set("minPrice", String(intent.minPrice));
  if (intent.maxPrice !== undefined) p.set("maxPrice", String(intent.maxPrice));
  if (intent.bedrooms !== undefined) p.set("beds", String(intent.bedrooms));
  if (intent.bathrooms !== undefined) p.set("baths", String(intent.bathrooms));
  if (intent.petFriendly) p.set("pets", "1");
  if (intent.utilitiesIncluded) p.set("utilities", "1");
  if (intent.parkingIncluded) p.set("parking", "1");
  if (intent.stayMonths !== undefined) p.set("months", String(intent.stayMonths));
  if (intent.sort) p.set("sort", intent.sort);
  return p;
}

/** Normalize an untrusted intent (e.g. from an API caller or agent). */
export function sanitizeIntent(input: Partial<SearchIntent>): SearchIntent {
  const num = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : undefined;
  return {
    raw: String(input.raw ?? "").slice(0, 300),
    text: String(input.text ?? "").slice(0, 200),
    city: input.city ? String(input.city).slice(0, 80) : undefined,
    state: normalizeState(input.state ?? undefined),
    propertyType: PROPERTY_TYPES.includes(input.propertyType as PropertyType)
      ? (input.propertyType as PropertyType)
      : undefined,
    tags: Array.isArray(input.tags) ? input.tags.filter((t) => typeof t === "string" && TAG_BY_ID[t]).slice(0, 12) : [],
    minPrice: num(input.minPrice, 0, 100000),
    maxPrice: num(input.maxPrice, 0, 100000),
    bedrooms: num(input.bedrooms, 0, 20),
    bathrooms: num(input.bathrooms, 0, 20),
    petFriendly: input.petFriendly === true || undefined,
    utilitiesIncluded: input.utilitiesIncluded === true || undefined,
    parkingIncluded: input.parkingIncluded === true || undefined,
    stayMonths: num(input.stayMonths, 1, 24),
    sort: input.sort === "price_asc" || input.sort === "price_desc" || input.sort === "newest" ? input.sort : undefined,
  };
}
