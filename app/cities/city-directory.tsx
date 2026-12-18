"use client";

import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { MapPinOff, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { City } from "@/lib/cities";
import { cityHref } from "@/components/top-cities";

/** Filterable city directory grouped by state. Props-driven (no Convex). */
export function CityDirectory({ cities, defaultQuery = "" }: { cities: City[]; defaultQuery?: string }) {
  const [query, setQuery] = useState(defaultQuery);
  const q = useDeferredValue(query.trim().toLowerCase());

  const groups = useMemo(() => {
    const match = (c: City) =>
      !q || c.name.toLowerCase().includes(q) || c.state.toLowerCase().includes(q) || c.stateCode.toLowerCase() === q;
    const byState = new Map<string, { state: string; code: string; cities: City[] }>();
    for (const c of cities) {
      if (!match(c)) continue;
      const g = byState.get(c.stateCode) ?? { state: c.state, code: c.stateCode, cities: [] };
      g.cities.push(c);
      byState.set(c.stateCode, g);
    }
    return [...byState.values()]
      .sort((a, b) => a.state.localeCompare(b.state))
      .map((g) => ({ ...g, cities: g.cities.sort((a, b) => a.name.localeCompare(b.name)) }));
  }, [cities, q]);

  const count = groups.reduce((n, g) => n + g.cities.length, 0);

  return (
    <div>
      <div className="sticky top-16 z-10 -mx-4 border-b border-border bg-background/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3 sm:shadow-sm">
        <label htmlFor="city-filter" className="sr-only">
          Filter cities
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id="city-filter"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by city or state"
            autoComplete="off"
            className="h-11 pl-9 pr-10"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="press absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
        <p className="mt-2 px-1 text-xs text-muted-foreground" aria-live="polite">
          {count} {count === 1 ? "city" : "cities"} in {groups.length} {groups.length === 1 ? "state" : "states"}
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
            <MapPinOff className="h-5 w-5" aria-hidden />
          </span>
          <p className="mt-3 text-sm text-muted-foreground">No cities in our directory match &ldquo;{query}&rdquo;.</p>
          <Button asChild className="press mt-4">
            <Link href={`/search?q=${encodeURIComponent(query)}`}>Search homes for &ldquo;{query}&rdquo;</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-8 columns-1 gap-8 min-[480px]:columns-2 lg:columns-3">
          {groups.map((g) => (
            <section key={g.code} aria-labelledby={`state-${g.code}`} className="mb-8 break-inside-avoid">
              <h2 id={`state-${g.code}`} className="flex items-baseline gap-2 border-b border-border pb-2 text-[15px] font-semibold text-foreground">
                {g.state}
                <Link
                  href={`/search?state=${encodeURIComponent(g.code)}`}
                  className="link-underline -my-3 ml-auto inline-flex shrink-0 py-3 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  All of {g.code}
                </Link>
              </h2>
              <ul className="mt-2">
                {g.cities.map((c) => (
                  <li key={c.name}>
                    <Link
                      href={cityHref(c)}
                      className="flex min-h-11 items-center justify-between rounded-lg px-2 text-sm text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
                    >
                      {c.name}
                      {c.popular ? <span className="text-xs text-muted-foreground">Popular</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
