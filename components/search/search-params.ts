/**
 * URL <-> SearchIntent mapping for /search. The URL is the single source of
 * truth: the page reconstructs the intent from params on every render and
 * every UI change writes a new URL. Pure module (no React), safe on the server.
 */
import { parseIntent, intentToParams, sanitizeIntent, type SearchIntent } from "@/lib/intent";
import { PROPERTY_TYPES, type PropertyType } from "@/lib/taxonomy";

export type SearchView = "list" | "split" | "map";
export type SearchSort = NonNullable<SearchIntent["sort"]>;

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface SearchState {
  intent: SearchIntent;
  page: number;
  view: SearchView | null;
  bounds: Bounds | null;
}

type ParamSource = URLSearchParams | Record<string, string | string[] | undefined>;

function getter(src: ParamSource) {
  if (src instanceof URLSearchParams) return (k: string) => src.get(k) ?? undefined;
  return (k: string) => {
    const v = src[k];
    return Array.isArray(v) ? v[0] : v;
  };
}

const num = (v: string | undefined) => {
  if (v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

export function parseBounds(v: string | undefined): Bounds | null {
  if (!v) return null;
  const parts = v.split(",").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [north, south, east, west] = parts;
  if (north <= south || Math.abs(north) > 90 || Math.abs(south) > 90) return null;
  return { north, south, east, west };
}

export function formatBounds(b: Bounds): string {
  const r = (n: number) => Math.round(n * 1e4) / 1e4;
  return [r(b.north), r(b.south), r(b.east), r(b.west)].join(",");
}

/**
 * Rebuild the intent: `q` is parsed first, then every explicit param overrides
 * the parsed value. An explicit empty value ("city=") clears a parsed facet, so
 * removing a chip works even when the facet came from `q`.
 */
export function searchStateFromParams(src: ParamSource): SearchState {
  const get = getter(src);
  const q = get("q") ?? "";
  const base = parseIntent(q);
  const intent: SearchIntent = { ...base, tags: [...base.tags] };

  const has = (k: string) => get(k) !== undefined;
  if (has("city")) intent.city = get("city") || undefined;
  if (has("state")) intent.state = get("state") || undefined;
  if (has("type")) {
    const t = get("type");
    intent.propertyType = PROPERTY_TYPES.includes(t as PropertyType) ? (t as PropertyType) : undefined;
  }
  if (has("tags")) intent.tags = (get("tags") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (has("minPrice")) intent.minPrice = num(get("minPrice"));
  if (has("maxPrice")) intent.maxPrice = num(get("maxPrice"));
  if (has("beds")) intent.bedrooms = num(get("beds"));
  if (has("baths")) intent.bathrooms = num(get("baths"));
  if (has("pets")) intent.petFriendly = get("pets") === "1" || undefined;
  if (has("utilities")) intent.utilitiesIncluded = get("utilities") === "1" || undefined;
  if (has("parking")) intent.parkingIncluded = get("parking") === "1" || undefined;
  if (has("months")) intent.stayMonths = num(get("months"));
  if (has("sort")) {
    const s = get("sort");
    intent.sort = s === "price_asc" || s === "price_desc" || s === "newest" ? s : undefined;
  }
  if (has("text")) intent.text = get("text") ?? "";

  // Legacy links (/search?location=Austin, TX&budget=2000) keep working.
  const legacyLocation = get("location");
  if (legacyLocation && !q && !intent.city && !intent.state) {
    const parsed = parseIntent(legacyLocation);
    intent.city = parsed.city;
    intent.state = parsed.state;
    if (!parsed.city && !parsed.state) intent.text = parsed.text;
  }
  const legacyBudget = num(get("budget"));
  if (legacyBudget !== undefined && intent.maxPrice === undefined && legacyBudget < 9999) intent.maxPrice = legacyBudget;

  const clean = sanitizeIntent(intent);
  const page = Math.max(1, Math.floor(num(get("page")) ?? 1));
  const v = get("view");
  const view: SearchView | null = v === "list" || v === "split" || v === "map" ? v : null;
  return { intent: clean, page, view, bounds: parseBounds(get("bounds")) };
}

/**
 * Serialize a full search state. Facets that `q` would re-introduce but the
 * user removed are written as explicit empty params so they stay removed.
 */
export function paramsFromSearchState(state: {
  intent: SearchIntent;
  page?: number;
  view?: SearchView | null;
  bounds?: Bounds | null;
}): URLSearchParams {
  const { intent } = state;
  const p = intentToParams(intent);
  if (intent.raw) {
    const parsed = parseIntent(intent.raw);
    const clear = (cond: boolean, key: string) => {
      if (cond && !p.has(key)) p.set(key, "");
    };
    clear(Boolean(parsed.city) && !intent.city, "city");
    clear(Boolean(parsed.state) && !intent.state, "state");
    clear(Boolean(parsed.propertyType) && !intent.propertyType, "type");
    clear(parsed.tags.length > 0 && intent.tags.length === 0, "tags");
    clear(parsed.minPrice !== undefined && intent.minPrice === undefined, "minPrice");
    clear(parsed.maxPrice !== undefined && intent.maxPrice === undefined, "maxPrice");
    clear(parsed.bedrooms !== undefined && intent.bedrooms === undefined, "beds");
    clear(parsed.bathrooms !== undefined && intent.bathrooms === undefined, "baths");
    clear(Boolean(parsed.petFriendly) && !intent.petFriendly, "pets");
    clear(Boolean(parsed.utilitiesIncluded) && !intent.utilitiesIncluded, "utilities");
    clear(Boolean(parsed.parkingIncluded) && !intent.parkingIncluded, "parking");
    clear(parsed.stayMonths !== undefined && intent.stayMonths === undefined, "months");
    clear(Boolean(parsed.sort) && !intent.sort, "sort");
    if (parsed.text && parsed.text !== intent.text) p.set("text", intent.text);
  }
  if (state.page && state.page > 1) p.set("page", String(state.page));
  if (state.view) p.set("view", state.view);
  if (state.bounds) p.set("bounds", formatBounds(state.bounds));
  return p;
}

/** The intent shape accepted by api.listings.search / api.savedSearches.save. */
export function intentForQuery(intent: SearchIntent) {
  const out: Record<string, unknown> = { tags: intent.tags };
  for (const [k, v] of Object.entries(intent)) {
    if (k === "tags") continue;
    if (v === undefined || v === "") continue;
    out[k] = v;
  }
  return out as Omit<SearchIntent, "propertyType"> & { propertyType?: string };
}

/** A short human title for a search, used for page headings and saved-search names. */
export function describeIntent(intent: SearchIntent): string {
  const where = intent.city ? `${intent.city}${intent.state ? `, ${intent.state}` : ""}` : intent.state ?? "";
  const what = intent.propertyType ? `${intent.propertyType.toLowerCase()}s` : "furnished rentals";
  if (where) return `${what[0].toUpperCase()}${what.slice(1)} in ${where}`;
  if (intent.raw) return intent.raw;
  return "Furnished monthly rentals";
}
