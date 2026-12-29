import { DESTINATION_AREAS } from "./destination-areas";
import { PROPERTY_TYPES, type PropertyType } from "./search-options";
import { US_STATES, normalizeState } from "./locations";

/**
 * Controlled vocabulary for listing tags and intent search ("rustic winter
 * cabin in Arizona"). A tag id is a unique lowercase slug; `group` only
 * organizes the owner picker and the chips.
 *
 * Amenities stay in `AMENITIES` (lib/search-options.ts) and property types in
 * `PROPERTY_TYPES`. Tags never duplicate them: a pool is the "Pool" amenity,
 * not a tag. Synonyms feed the intent parser (lib/intent.ts) and the indexed
 * `searchText` of each listing.
 *
 * Pure module: safe in client components, server components and Convex.
 */

export type TagGroup = "style" | "setting" | "season" | "audience" | "feature";

export type TagDef = {
  id: string;
  group: TagGroup;
  label: string;
  /** Lowercase phrases that imply this tag in a search query (label included). */
  synonyms: string[];
  /**
   * Narrower phrases that show a listing's own title or description describes
   * the tag. Ambiguous query synonyms ("view", "remote", "spa") are left out.
   */
  describes: string[];
};

export const TAG_GROUPS: { id: TagGroup; label: string; description: string }[] =
  [
    { id: "style", label: "Style", description: "The look and feel of the home" },
    { id: "setting", label: "Setting", description: "What surrounds the home" },
    { id: "season", label: "Best season", description: "When the home works best" },
    { id: "audience", label: "Great for", description: "Who the home is set up for" },
    { id: "feature", label: "Standout features", description: "Details travelers search for" },
  ];

const tag = (
  group: TagGroup,
  id: string,
  label: string,
  synonyms: string[] = [],
  describes?: string[],
): TagDef => ({
  id,
  group,
  label,
  synonyms: [...new Set([label.toLowerCase(), ...synonyms])],
  describes: describes ?? [
    ...new Set([label.toLowerCase(), ...synonyms.slice(0, 1)]),
  ],
});

export const TAGS: TagDef[] = [
  tag("style", "rustic", "Rustic", ["log", "lodge", "timber", "barn", "barnhouse", "western"]),
  tag("style", "modern", "Modern", ["contemporary", "sleek", "new build", "renovated", "updated"]),
  tag("style", "luxury", "Luxury", ["luxurious", "upscale", "high end", "high-end", "premium", "executive"]),
  tag("style", "cozy", "Cozy", ["cosy", "snug", "charming", "quaint"]),
  tag("style", "minimalist", "Minimalist", ["minimal", "scandinavian", "scandi", "clean lines"]),
  tag("style", "historic", "Historic", ["victorian", "craftsman", "brownstone", "vintage"]),
  tag("style", "industrial", "Industrial", ["warehouse", "exposed brick"]),
  tag("style", "farmhouse", "Farmhouse", ["farm", "ranch", "homestead"], ["farmhouse", "homestead"]),
  tag("style", "boho", "Boho", ["bohemian", "eclectic", "artsy"]),
  tag("style", "midcentury", "Mid-century", ["mid century", "mid-century modern", "mcm", "retro"]),

  ...DESTINATION_AREAS.map(area => tag("setting", area.id, area.label, area.aliases)),
  tag("setting", "mountain", "Mountain", ["mountains", "alpine", "ski", "slopes", "foothills"]),
  tag("setting", "beach", "Beach", ["beachfront", "ocean", "oceanfront", "seaside", "coastal", "shore"]),
  tag("setting", "lakefront", "Lakefront", ["lake", "lakeside", "lake house"], ["lakefront", "lakeside", "lake house"]),
  tag("setting", "desert", "Desert", ["southwest", "southwestern", "adobe", "cactus"]),
  tag("setting", "forest", "Forest", ["woods", "wooded", "woodland", "trees", "forest setting"]),
  tag("setting", "downtown", "Downtown", ["city center", "urban", "uptown"]),
  tag("setting", "suburban", "Suburban", ["suburbs", "residential"]),
  tag("setting", "countryside", "Countryside", ["rural", "country", "acreage", "remote"], ["countryside", "rural"]),
  tag("setting", "waterfront", "Waterfront", ["river", "riverfront", "bay", "harbor", "canal"]),
  tag("setting", "near-hospitals", "Near hospitals", ["hospital", "hospitals", "medical center", "medical district"]),
  tag("setting", "near-campus", "Near campus", ["university", "college", "campus"]),

  tag("season", "winter", "Winter", ["snow", "snowy", "ski season"]),
  tag("season", "spring", "Spring", ["springtime"]),
  tag("season", "summer", "Summer", ["summertime"]),
  tag("season", "fall", "Fall", ["autumn", "foliage"]),
  tag("season", "snowbird", "Snowbird", ["snowbirds", "winter sun", "escape the cold", "warm winter"]),

  tag("audience", "travel-nurses", "Travel nurses", ["travel nurse", "traveling nurse", "nurse", "nurses", "healthcare worker", "clinician"]),
  tag("audience", "corporate", "Corporate stays", ["corporate", "business travel", "business", "consultant", "work trip"]),
  tag("audience", "families", "Families", ["family", "kids", "children", "family friendly", "kid friendly"]),
  tag("audience", "remote-work", "Remote workers", ["remote work", "remote worker", "digital nomad", "nomad", "work from home", "wfh"]),
  tag("audience", "relocation", "Relocation", ["relocating", "moving", "between homes"]),
  tag("audience", "insurance", "Insurance housing", ["insurance", "displaced", "temporary housing"]),
  tag("audience", "students", "Students and interns", ["student", "students", "intern", "interns", "internship"]),
  tag("audience", "military", "Military", ["pcs", "tdy", "near base", "military base"]),

  tag("feature", "marble-floors", "Marble floors", ["marble flooring", "marble floor", "marble tile floors"],
      ["marble floors", "marble flooring", "marble floor", "marble tile floors"]),
  tag("feature", "hot-tub", "Hot tub", ["jacuzzi", "spa"]),
  tag("feature", "fireplace", "Fireplace", ["wood stove", "wood-burning", "fire pit"]),
  tag("feature", "views", "Great views", ["view", "views", "scenic", "panoramic"], ["great views", "scenic", "panoramic"]),
  tag("feature", "ev-charging", "EV charging", ["ev charger", "electric vehicle", "tesla charger"]),
  tag("feature", "garage", "Garage", ["covered parking", "garage parking"]),
  tag("feature", "outdoor-space", "Outdoor space", ["patio", "deck", "yard", "backyard", "garden", "porch"]),
  tag("feature", "quiet", "Quiet", ["peaceful", "tranquil", "calm", "secluded"]),
  tag("feature", "walkable", "Walkable", ["walk to", "walking distance"]),
];

export const TAG_BY_ID: Record<string, TagDef> = Object.fromEntries(
  TAGS.map((t) => [t.id, t]),
);

export const TAG_IDS: readonly string[] = TAGS.map((t) => t.id);

/** Tags an owner may set on one listing. */
export const MAX_LISTING_TAGS = 16;
/** Tags one search may require. */
export const MAX_SEARCH_TAGS = 12;

export function tagsInGroup(group: TagGroup): TagDef[] {
  return TAGS.filter((t) => t.group === group);
}

export function tagLabel(id: string): string {
  return TAG_BY_ID[id]?.label ?? id;
}

/** Known tag ids only, de-duplicated, in vocabulary order, capped. */
export function sanitizeTags(
  tags: readonly string[],
  max = MAX_LISTING_TAGS,
): string[] {
  const wanted = new Set(tags.map((t) => t.trim().toLowerCase()));
  return TAG_IDS.filter((id) => wanted.has(id)).slice(0, max);
}

/** Free-text phrases that identify a property type. */
export const PROPERTY_TYPE_SYNONYMS: Record<PropertyType, string[]> = {
  Apartment: ["apartment", "apartments", "apt", "flat", "flats"],
  House: ["house", "home", "single family", "single-family", "bungalow", "villa", "villas", "houses"],
  Condo: ["condo", "condominium", "condos"],
  Studio: ["studio", "efficiency"],
  Townhouse: ["townhouse", "townhome", "rowhouse", "row house"],
  Room: ["private room", "room for rent", "room"],
  Cabin: ["cabin", "cabins", "chalet", "a-frame", "a frame"],
  Cottage: ["cottage", "casita"],
  Loft: ["loft"],
  Guesthouse: ["guesthouse", "guest house", "adu", "in-law suite", "carriage house"],
};

/**
 * Tags implied by structured listing fields, so owners do not enter them
 * twice and free text agrees with filters.
 */
export function deriveSystemTags(listing: {
  city?: string;
  state?: string;
  amenities: readonly string[];
}): string[] {
  const tags = listing.amenities.includes("Balcony") ? ["outdoor-space"] : [];
  const city = listing.city?.trim().toLowerCase();
  const state = listing.state && normalizeState(listing.state);
  if (city && state) {
    for (const area of DESTINATION_AREAS) {
      if (area.region === state && area.towns?.some(town => town.toLowerCase() === city))
        tags.push(area.id);
    }
  }
  return tags;
}

/** Owner tags plus derived tags, as used for matching. */
export function effectiveTags(listing: {
  city?: string;
  state?: string;
  tags?: readonly string[];
  amenities: readonly string[];
}): string[] {
  return sanitizeTags(
    [...(listing.tags ?? []), ...deriveSystemTags(listing)],
    TAG_IDS.length,
  );
}

const MAX_SEARCH_TEXT = 6000;

/**
 * The text Convex indexes for full-text search (`listings.searchText`). Tag
 * labels and their first synonyms are included, so "snowy log cabin" finds a
 * listing tagged rustic and winter even when the description never says so.
 * The private street address is never included.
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
    US_STATES[code] ? code : listing.state,
    US_STATES[code] ?? "",
    listing.zip ?? "",
    listing.propertyType,
    ...((PROPERTY_TYPES as readonly string[]).includes(listing.propertyType)
      ? PROPERTY_TYPE_SYNONYMS[listing.propertyType as PropertyType].slice(0, 3)
      : []),
    ...listing.amenities,
  ];
  for (const id of effectiveTags(listing)) {
    const def = TAG_BY_ID[id];
    parts.push(def.label, ...def.synonyms.slice(0, 4));
  }
  // Description last and truncated: Convex caps the terms it indexes.
  parts.push(listing.description.slice(0, 4000));
  return parts
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_SEARCH_TEXT);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-phrase, case-insensitive match that ignores word fragments. */
export function phraseRe(phrase: string, flags = "i") {
  return new RegExp(`(?<![a-z0-9])${escapeRe(phrase)}(?![a-z0-9])`, flags);
}

/**
 * A listing has a tag when the owner set it, when its fields imply it, or when
 * its own title or description names it ("a rustic log cabin"), so untagged
 * listings are not hidden from an honest match.
 */
export function listingHasTag(
  listing: {
    title: string;
    description?: string;
    tags?: readonly string[];
    amenities: readonly string[];
  },
  id: string,
): boolean {
  if (effectiveTags(listing).includes(id)) return true;
  const def = TAG_BY_ID[id];
  if (!def) return false;
  const text = `${listing.title} ${listing.description ?? ""}`.toLowerCase();
  return def.describes.some((s) => phraseRe(s).test(text));
}
