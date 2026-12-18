/**
 * Controlled vocabulary for listing tags and intent-driven search.
 *
 * A tag id is `<group>:<slug>`. Hosts pick tags from these groups when they
 * create a listing; additional "system" tags are derived from structured
 * fields (see `deriveSystemTags`). Synonyms power the intent parser and the
 * listing `searchText` field, so a query like "snowy log cabin" can match a
 * listing tagged `style:rustic` + `season:winter` + type Cabin.
 *
 * Pure module: safe to import from client components, server components and
 * Convex functions.
 */

export type TagGroup = "style" | "setting" | "season" | "audience" | "feature";

export interface TagDef {
  id: string;
  group: TagGroup;
  label: string;
  /** Lowercase phrases that imply this tag in free text. */
  synonyms: string[];
}

export const TAG_GROUPS: { id: TagGroup; label: string; description: string }[] = [
  { id: "style", label: "Style", description: "Look and feel of the home" },
  { id: "setting", label: "Setting", description: "What surrounds the home" },
  { id: "season", label: "Best season", description: "When the home shines" },
  { id: "audience", label: "Great for", description: "Who the home is set up for" },
  { id: "feature", label: "Standout features", description: "Details guests search for" },
];

const t = (group: TagGroup, slug: string, label: string, synonyms: string[] = []): TagDef => ({
  id: `${group}:${slug}`,
  group,
  label,
  synonyms: [label.toLowerCase(), ...synonyms],
});

export const TAGS: TagDef[] = [
  // Style
  t("style", "rustic", "Rustic", ["log", "lodge", "timber", "barn", "barnhouse", "western"]),
  t("style", "modern", "Modern", ["contemporary", "sleek", "new build", "renovated", "updated"]),
  t("style", "luxury", "Luxury", ["luxurious", "upscale", "high end", "high-end", "premium", "executive"]),
  t("style", "cozy", "Cozy", ["cosy", "snug", "charming", "quaint"]),
  t("style", "minimalist", "Minimalist", ["minimal", "scandinavian", "scandi", "clean lines"]),
  t("style", "historic", "Historic", ["victorian", "craftsman", "brownstone", "vintage", "classic"]),
  t("style", "industrial", "Industrial", ["warehouse", "exposed brick"]),
  t("style", "farmhouse", "Farmhouse", ["farm", "ranch", "homestead"]),
  t("style", "boho", "Boho", ["bohemian", "eclectic", "artsy"]),
  t("style", "midcentury", "Mid-century", ["mid century", "mid-century modern", "mcm", "retro"]),

  // Setting
  t("setting", "mountain", "Mountain", ["mountains", "alpine", "ski", "slopes", "foothills"]),
  t("setting", "beach", "Beach", ["beachfront", "ocean", "oceanfront", "seaside", "coastal", "shore"]),
  t("setting", "lake", "Lakefront", ["lake", "lakeside", "lake house"]),
  t("setting", "desert", "Desert", ["southwest", "southwestern", "adobe", "cactus"]),
  t("setting", "forest", "Forest", ["woods", "wooded", "woodland", "trees", "secluded"]),
  t("setting", "downtown", "Downtown", ["city center", "urban", "uptown", "city"]),
  t("setting", "suburban", "Suburban", ["suburbs", "residential", "neighborhood"]),
  t("setting", "rural", "Countryside", ["rural", "country", "countryside", "acreage", "remote"]),
  t("setting", "waterfront", "Waterfront", ["river", "riverfront", "bay", "harbor", "canal"]),
  t("setting", "medical-district", "Near hospitals", ["hospital", "medical center", "medical district"]),
  t("setting", "campus", "Near campus", ["university", "college", "campus"]),

  // Season
  t("season", "winter", "Winter", ["snow", "snowy", "ski season", "december", "january", "february", "holiday", "holidays"]),
  t("season", "spring", "Spring", ["march", "april"]),
  t("season", "summer", "Summer", ["june", "july", "august", "summertime"]),
  t("season", "fall", "Fall", ["autumn", "september", "october", "november", "foliage"]),
  t("season", "snowbird", "Snowbird", ["snowbirds", "winter sun", "escape the cold", "warm winter"]),

  // Audience
  t("audience", "travel-nurse", "Travel nurses", ["travel nurse", "nurse", "nurses", "healthcare worker", "clinician", "traveling nurse"]),
  t("audience", "corporate", "Corporate stays", ["corporate", "business travel", "business", "consultant", "work trip"]),
  t("audience", "family", "Families", ["family", "kids", "children", "family friendly", "kid friendly"]),
  t("audience", "remote-work", "Remote workers", ["remote work", "digital nomad", "nomad", "work from home", "wfh"]),
  t("audience", "relocation", "Relocation", ["relocating", "moving", "between homes", "home renovation"]),
  t("audience", "insurance", "Insurance housing", ["insurance", "displaced", "temporary housing"]),
  t("audience", "students", "Students & interns", ["student", "students", "intern", "interns", "internship"]),
  t("audience", "military", "Military", ["pcs", "tdy", "military", "near base", "military base"]),

  // Features
  t("feature", "hot-tub", "Hot tub", ["jacuzzi", "spa", "hot tub"]),
  t("feature", "fireplace", "Fireplace", ["wood stove", "wood-burning", "fire pit"]),
  t("feature", "workspace", "Dedicated workspace", ["desk", "office", "workspace", "home office"]),
  t("feature", "fast-wifi", "Fast Wi-Fi", ["fast wifi", "gigabit", "fiber", "high speed internet", "high-speed internet"]),
  t("feature", "views", "Great views", ["view", "views", "scenic", "panoramic"]),
  t("feature", "pool", "Pool", ["swimming pool"]),
  t("feature", "gym", "Gym", ["fitness center", "fitness"]),
  t("feature", "in-unit-laundry", "In-unit laundry", ["washer", "dryer", "laundry", "washer/dryer"]),
  t("feature", "ev-charging", "EV charging", ["ev charger", "electric vehicle", "tesla charger"]),
  t("feature", "accessible", "Step-free access", ["accessible", "wheelchair", "ada", "step free", "no stairs"]),
  t("feature", "garage", "Garage", ["covered parking", "garage parking"]),
  t("feature", "outdoor-space", "Outdoor space", ["patio", "deck", "yard", "backyard", "balcony", "garden", "porch"]),
  t("feature", "quiet", "Quiet", ["peaceful", "tranquil", "calm"]),
  t("feature", "walkable", "Walkable", ["walkable", "walk to", "walking distance"]),
];

export const TAG_BY_ID: Record<string, TagDef> = Object.fromEntries(TAGS.map((tag) => [tag.id, tag]));

export const TAG_IDS = new Set(TAGS.map((tag) => tag.id));

export function tagsInGroup(group: TagGroup): TagDef[] {
  return TAGS.filter((tag) => tag.group === group);
}

export function tagLabel(id: string): string {
  return TAG_BY_ID[id]?.label ?? id;
}

/** Keep only known tag ids, de-duplicated, capped to protect index size. */
export function sanitizeTags(tags: readonly string[], max = 16): string[] {
  const out: string[] = [];
  for (const id of tags) {
    if (TAG_IDS.has(id) && !out.includes(id)) out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

export const PROPERTY_TYPES = [
  "Apartment",
  "House",
  "Condo",
  "Studio",
  "Townhouse",
  "Cabin",
  "Cottage",
  "Loft",
  "Guesthouse",
  "Room",
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** Free-text phrases that identify a property type. */
export const PROPERTY_TYPE_SYNONYMS: Record<PropertyType, string[]> = {
  Apartment: ["apartment", "apartments", "apt", "flat"],
  House: ["house", "home", "single family", "single-family", "bungalow"],
  Condo: ["condo", "condominium", "condos"],
  Studio: ["studio", "efficiency"],
  Townhouse: ["townhouse", "townhome", "rowhouse", "row house"],
  Cabin: ["cabin", "cabins", "chalet", "a-frame", "a frame"],
  Cottage: ["cottage", "casita"],
  Loft: ["loft"],
  Guesthouse: ["guesthouse", "guest house", "adu", "mother-in-law", "in-law suite", "carriage house"],
  Room: ["private room", "room", "room for rent", "shared"],
};

/**
 * Tags derived from structured listing fields so hosts do not have to
 * double-enter them, and so filters and free text agree.
 */
export function deriveSystemTags(listing: {
  amenities: readonly string[];
  petFriendly: boolean;
  parkingIncluded: boolean;
}): string[] {
  const tags: string[] = [];
  const a = new Set(listing.amenities.map((x) => x.toLowerCase()));
  if (a.has("pool")) tags.push("feature:pool");
  if (a.has("gym")) tags.push("feature:gym");
  if (a.has("washer/dryer")) tags.push("feature:in-unit-laundry");
  if (a.has("balcony")) tags.push("feature:outdoor-space");
  if (a.has("wifi")) tags.push("feature:fast-wifi");
  return tags;
}

const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
  ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada",
  NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

export const US_STATES = STATE_NAMES;

/** Normalize "Arizona", "arizona", "AZ", "az" to "AZ". Returns undefined if unknown. */
export function normalizeState(input: string | undefined | null): string | undefined {
  if (!input) return undefined;
  const s = input.trim();
  if (!s) return undefined;
  const upper = s.toUpperCase();
  if (STATE_NAMES[upper]) return upper;
  const lower = s.toLowerCase();
  for (const [code, name] of Object.entries(STATE_NAMES)) {
    if (name.toLowerCase() === lower) return code;
  }
  return undefined;
}

export function stateName(code: string): string {
  return STATE_NAMES[code.toUpperCase()] ?? code;
}

/**
 * Text that gets indexed by Convex full-text search. Includes tag labels and
 * synonyms so free-text queries hit tagged listings even when the host did not
 * use those words in the description.
 */
export function buildSearchText(listing: {
  title: string;
  description: string;
  city: string;
  state: string;
  zip?: string;
  propertyType: string;
  amenities: readonly string[];
  tags?: readonly string[];
}): string {
  const code = normalizeState(listing.state);
  const parts: string[] = [
    listing.title,
    listing.city,
    code ?? listing.state,
    code ? stateName(code) : "",
    listing.zip ?? "",
    listing.propertyType,
    ...(PROPERTY_TYPE_SYNONYMS[listing.propertyType as PropertyType] ?? []).slice(0, 3),
    ...listing.amenities,
  ];
  for (const id of listing.tags ?? []) {
    const def = TAG_BY_ID[id];
    if (def) parts.push(def.label, ...def.synonyms.slice(0, 4));
  }
  // Description last and truncated: Convex search caps indexed terms.
  parts.push(listing.description.slice(0, 4000));
  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}
