"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { MagnifyingGlass as Search, MapPin, CaretDown as ChevronDown } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { TOP_CITIES, STATES, type City } from "@/lib/cities";

type SortOption = "popular" | "alpha" | "state";

export default function TopCities() {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("popular");
  const [selectedState, setSelectedState] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);

  const filtered = useMemo(() => {
    let cities = [...TOP_CITIES];

    if (search) {
      const q = search.toLowerCase();
      cities = cities.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.state.toLowerCase().includes(q) ||
          c.stateCode.toLowerCase().includes(q),
      );
    }

    if (selectedState !== "all") {
      cities = cities.filter((c) => c.stateCode === selectedState);
    }

    switch (sortBy) {
      case "alpha":
        cities.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "state":
        cities.sort((a, b) =>
          a.stateCode !== b.stateCode
            ? a.stateCode.localeCompare(b.stateCode)
            : a.name.localeCompare(b.name),
        );
        break;
      case "popular":
      default:
        cities.sort((a, b) => {
          if (a.popular && !b.popular) return -1;
          if (!a.popular && b.popular) return 1;
          return a.name.localeCompare(b.name);
        });
    }

    return cities;
  }, [search, sortBy, selectedState]);

  const displayed = showAll ? filtered : filtered.slice(0, 100);

  return (
    <div className="public-content-width public-content-width--flush">
      <section className="public-content-section public-content-section--first">
        <h2>Browse cities for your monthly rental search</h2>
        <p>Choose a city to see furnished monthly rentals there.</p>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3 mb-8">
          {/* Search */}
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8a8a8a]" />
            <input
              type="text"
              aria-label="Search cities"
              placeholder="Search cities"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-full border border-[#e5e5e5] bg-white pl-10 pr-4 text-sm text-[#222] placeholder:text-[#8a8a8a] focus:outline-none focus-visible:border-[#222] focus-visible:ring-2 focus-visible:ring-black/10"
            />
          </div>

          {/* Sort */}
          <div className="flex h-10 items-center gap-1 rounded-full bg-[#f5f5f5] p-1" role="group" aria-label="Sort cities">
            <span className="px-2 text-xs font-medium text-[#616161]">Sort</span>
            {(
              [
                { value: "popular", label: "Selected first" },
                { value: "alpha", label: "A–Z" },
                { value: "state", label: "By state" },
              ] as { value: SortOption; label: string }[]
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={sortBy === opt.value}
                onClick={() => setSortBy(opt.value)}
                className={cn(
                  "h-8 rounded-full px-3 text-xs font-medium transition-colors",
                  sortBy === opt.value
                    ? "bg-white text-[#222] shadow-sm"
                    : "text-[#616161] hover:text-[#222]",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* State filter. The important modifiers beat the global
              `.furnish-ui select` field rule so this matches the pill row. */}
          <div className="relative">
            <select
              value={selectedState}
              aria-label="Filter by state"
              onChange={(e) => setSelectedState(e.target.value)}
              className="h-10 cursor-pointer appearance-none !rounded-full !border-[#e5e5e5] bg-white pl-4 pr-9 !text-sm text-[#222] focus:outline-none focus-visible:border-[#222] focus-visible:ring-2 focus-visible:ring-black/10"
            >
              <option value="all">All states</option>
              {STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a8a8a]" />
          </div>

          {search || selectedState !== "all" ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedState("all");
              }}
              className="px-2 text-xs text-[#616161] underline hover:text-[#222]"
            >
              Clear filters
            </button>
          ) : null}
        </div>

        {/* Results count */}
        {(search || selectedState !== "all") && (
          <p className="mb-4 text-sm text-[#616161]" aria-live="polite">
            {filtered.length} {filtered.length === 1 ? "city" : "cities"} found
          </p>
        )}

        {/* City grid */}
        {sortBy === "state" ? (
          <CityByState cities={displayed} />
        ) : (
          <CityGrid cities={displayed} />
        )}

        {filtered.length > 100 && !showAll && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="mt-6 text-sm font-medium text-[#222] underline"
          >
            Show all {filtered.length} cities
          </button>
        )}

        {filtered.length === 0 && (
          <p className="py-8 text-center text-sm text-[#616161]">
            No cities found matching &quot;{search}&quot;.{" "}
            <button
              type="button"
              onClick={() => setSearch("")}
              className="text-[#222] underline"
            >
              Clear search
            </button>
          </p>
        )}
      </section>
    </div>
  );
}

function CityGrid({ cities }: { cities: City[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-3">
      {cities.map((city) => (
        <CityLink key={`${city.name}-${city.stateCode}`} city={city} />
      ))}
    </div>
  );
}

function CityByState({ cities }: { cities: City[] }) {
  const byState = useMemo(() => {
    const map = new Map<string, City[]>();
    for (const city of cities) {
      if (!map.has(city.stateCode)) map.set(city.stateCode, []);
      map.get(city.stateCode)!.push(city);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [cities]);

  return (
    <div className="space-y-8">
      {byState.map(([stateCode, stateCities]) => (
        <div key={stateCode}>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#222]">
            <MapPin className="w-3.5 h-3.5" />
            {stateCities[0].state} ({stateCode})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-2">
            {stateCities.map((city) => (
              <CityLink key={city.name} city={city} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CityLink({ city }: { city: City }) {
  return (
    <Link
      href={`/search?location=${encodeURIComponent(`${city.name}, ${city.stateCode}`)}&city=${encodeURIComponent(city.name)}&state=${encodeURIComponent(city.stateCode)}`}
      className={cn(
        "text-sm text-[#424242] transition-colors hover:text-[#222] hover:underline",
        city.popular && "font-medium text-[#222]",
      )}
    >
      {city.name}
      {city.popular && (
        <span className="ml-1 text-[10px] text-[#8a8a8a]" aria-hidden="true">★</span>
      )}
    </Link>
  );
}
