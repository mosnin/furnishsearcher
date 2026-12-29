import { US_STATES } from "./locations";
import { selectedArea, areaTitle } from "./destination-areas";
import type { SearchFilters } from "./search";

type Home = { city: string; state: string; tags?: string[] };

export function homeDestination(home: Home): {
  title: string;
  filters: SearchFilters;
} {
  const { city, state } = home;
  const area = selectedArea(home);
  // Group neighborhoods under the whole city. Multi-town destinations
  // such as islands and mountain regions can stand on their own.
  if (area?.towns && state === area.region) {
    const title = area.id === "florida-keys" ? area.label : [areaTitle(area), US_STATES[state] ?? state].join(", ");
    return { title, filters: { state, tags: [area.id] } };
  }
  return {
    title: [city, US_STATES[state] ?? state].filter(Boolean).join(", "),
    filters: { city, state },
  };
}

/** Group only the homes returned by the active search. Never fill out a short
 * row with a rental from another location or outside the guest's budget. */
export function homeCollections<T extends Home>(listings: T[]) {
  const byPlace = new Map<
    string,
    { title: string; filters: SearchFilters; homes: T[] }
  >();
  for (const listing of listings) {
    const { title, filters } = homeDestination(listing);
    const group = byPlace.get(title);
    if (group) group.homes.push(listing);
    else byPlace.set(title, { title, filters, homes: [listing] });
  }
  return [...byPlace.values()];
}
