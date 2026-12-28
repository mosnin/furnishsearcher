import { normalizeSearch, type SearchFilters } from "@/lib/search";
import {
  intentChips,
  intentFilters,
  parseIntent as parseSearchIntent,
  type IntentChip,
} from "@/lib/intent";

/**
 * Free text to Getaway's search filters for the agent API. It delegates to the
 * product parser in lib/intent.ts, so the API and the search pill read text the
 * same way and report the same chips.
 */
export type { IntentChip };
export type Intent = { filters: SearchFilters; chips: IntentChip[] };

/** Parses a stay description. Invalid combinations are dropped, never thrown. */
export function parseIntent(text: string): Intent {
  const parsed = intentFilters(parseSearchIntent(text));
  // An impossible range ("$4,000 to $1,000") is dropped; the rest still counts.
  if (
    parsed.minPrice !== undefined &&
    parsed.maxPrice !== undefined &&
    parsed.minPrice > parsed.maxPrice
  ) {
    delete parsed.minPrice;
    delete parsed.maxPrice;
  }
  let filters: SearchFilters;
  try {
    filters = normalizeSearch(parsed);
  } catch {
    filters = {};
  }
  return { filters, chips: chipsFor(filters) };
}

/** Removable chips describing the filters in effect. */
export function chipsFor(f: SearchFilters): IntentChip[] {
  return intentChips(f);
}
