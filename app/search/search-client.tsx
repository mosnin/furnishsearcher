"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { List, Map as MapIcon, MapPinOff } from "lucide-react";
import { api } from "@/convex/_generated/api";
import LeafletMap from "@/components/leaflet-map";
import { ListingFilters } from "@/components/listing-filters";
import { SaveSearchButton } from "@/components/save-search-button";
import { IntentSearch } from "@/components/search/intent-search";
import { IntentChips } from "@/components/search/intent-chips";
import { placeListings } from "@/components/search/geo";
import {
  describeIntent,
  intentForQuery,
  paramsFromSearchState,
  searchStateFromParams,
  type Bounds,
  type SearchView,
} from "@/components/search/search-params";
import {
  Pagination,
  ResultCount,
  ResultsGrid,
  ResultsGridSkeleton,
  SearchEmptyState,
  SortSelect,
  ViewToggle,
} from "@/components/search/search-ui";
import { useSavedListings } from "@/components/listing/use-saved-listings";
import { intentChips, removeChip, type IntentChip, type SearchIntent } from "@/lib/intent";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;
const EMPTY_INTENT: SearchIntent = { raw: "", text: "", tags: [] };

function subscribeLg(cb: () => void) {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const useIsDesktop = () =>
  useSyncExternalStore(
    subscribeLg,
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false
  );

type SearchResult = FunctionReturnType<typeof api.listings.search>;

export default function SearchClient() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const isDesktop = useIsDesktop();

  // The URL is the only source of truth for the search.
  const paramKey = params.toString();
  const state = useMemo(() => searchStateFromParams(new URLSearchParams(paramKey)), [paramKey]);
  const { intent, page, bounds } = state;
  const view: SearchView = state.view ?? (isDesktop ? "split" : "list");
  const effectiveView: SearchView = view === "split" && !isDesktop ? "list" : view;

  const write = useCallback(
    (next: { intent?: SearchIntent; page?: number; view?: SearchView | null; bounds?: Bounds | null }, mode: "replace" | "push" = "replace") => {
      const qs = paramsFromSearchState({
        intent: next.intent ?? intent,
        page: next.page ?? 1,
        view: next.view === undefined ? state.view : next.view,
        bounds: next.bounds === undefined ? bounds : next.bounds,
      }).toString();
      const url = qs ? `${pathname}?${qs}` : pathname;
      if (mode === "push") router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [intent, state.view, bounds, pathname, router]
  );

  const patch = useCallback((p: Partial<SearchIntent>) => write({ intent: { ...intent, ...p } }), [intent, write]);
  const reset = useCallback(() => write({ intent: { ...EMPTY_INTENT, city: intent.city, state: intent.state }, bounds: null }), [intent, write]);

  const queryArgs = useMemo(
    () => ({ intent: intentForQuery(intent), page, pageSize: PAGE_SIZE, ...(bounds ? { bounds } : {}) }),
    [intent, page, bounds]
  );
  const live = useQuery(api.listings.search, queryArgs);

  // Keep showing the previous results while the next page/filter loads.
  const [shown, setShown] = useState<SearchResult | undefined>(undefined);
  if (live !== undefined && live !== shown) setShown(live);
  const results = live ?? shown;
  const loading = live === undefined;

  const { savedSet, toggle } = useSavedListings();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const chips = useMemo(() => {
    const c = intentChips(intent);
    return bounds ? [...c, { key: "bounds" as IntentChip["key"], label: "Map area" }] : c;
  }, [intent, bounds]);
  const removeOne = (key: IntentChip["key"]) => {
    if ((key as string) === "bounds") return write({ bounds: null });
    write({ intent: removeChip(intent, key) });
  };

  const { points, unplaced } = useMemo(() => placeListings(results?.results ?? []), [results]);
  const fitKey = useMemo(() => points.map((p) => p.id).join(","), [points]);

  // Measure the sticky header so split/map views fill the rest of the viewport.
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeaderH(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fillHeight = `calc(100dvh - 4rem - ${headerH}px)`;

  const goPage = (p: number) => {
    write({ page: p }, "push");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cityHref = (city: string, st: string) =>
    `/search?${paramsFromSearchState({ intent: { ...intent, raw: "", text: "", city, state: st }, view: state.view }).toString()}`;

  const map = (
    <LeafletMap
      points={points}
      selectedId={selectedId}
      hoveredId={hoveredId}
      onSelect={setSelectedId}
      onSearchArea={(b) => write({ bounds: b })}
      fitKey={fitKey}
      bounds={bounds}
    />
  );
  const unplacedNote =
    unplaced > 0 ? (
      <p className="pointer-events-none absolute bottom-3 left-3 z-[500] inline-flex items-center gap-1.5 rounded-full bg-card/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-md">
        <MapPinOff className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        {unplaced} listing{unplaced === 1 ? "" : "s"} not shown on map
      </p>
    ) : null;

  const body = (() => {
    if (!results) return <ResultsGridSkeleton columns={effectiveView === "split" ? "split" : "list"} count={effectiveView === "split" ? 6 : 8} />;
    if (results.results.length === 0)
      return <SearchEmptyState chips={chips} intent={intent} onRemoveChip={removeOne} onReset={reset} cityHref={cityHref} />;
    return (
      <div className={cn("transition-opacity duration-fast", loading && "opacity-60")} aria-busy={loading}>
        <ResultsGrid
          listings={results.results}
          columns={effectiveView === "split" ? "split" : "list"}
          savedSet={savedSet}
          onToggleSave={toggle}
          selectedId={selectedId}
          onHoverChange={effectiveView === "split" ? setHoveredId : undefined}
        />
        <Pagination
          page={results.page}
          total={results.total}
          pageSize={results.pageSize}
          hasMore={results.hasMore}
          approximate={results.approximate}
          onPage={goPage}
        />
      </div>
    );
  })();

  return (
    <div>
      {/* Sticky search header */}
      <div ref={headerRef} className="relative z-30 border-b border-border bg-background/95 md:sticky md:top-16 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto max-w-screen-2xl space-y-3 px-4 py-3 sm:px-6 lg:px-8">
          <IntentSearch
            defaultValue={intent.raw}
            showChips={false}
            onSubmit={(next) => write({ intent: next, bounds: null }, "push")}
          />
          {chips.length > 0 && <IntentChips chips={chips} label="We understood" onRemove={removeOne} />}
          <div className="flex items-center gap-2">
            <ListingFilters
              intent={intent}
              facets={results?.facets}
              onChange={patch}
              onReset={reset}
              total={results?.total}
              approximate={results?.approximate}
              className="min-w-0 flex-1"
            />
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              <SortSelect value={intent.sort} onChange={(sort) => patch({ sort })} />
              <ViewToggle value={effectiveView} onChange={(v) => write({ view: v, page })} />
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3 py-4">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{describeIntent(intent)}</h1>
            <ResultCount total={results?.total} approximate={results?.approximate} loading={!results} />
          </div>
          <div className="flex items-center gap-2">
            <div className="md:hidden">
              <SortSelect value={intent.sort} onChange={(sort) => patch({ sort })} />
            </div>
            <SaveSearchButton intent={intent} />
          </div>
        </div>

        {effectiveView === "list" && <div className="pb-16">{body}</div>}

        {effectiveView === "split" && (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 pb-16">
            <div>{body}</div>
            <div className="sticky self-start overflow-hidden rounded-xl border border-border shadow-sm" style={{ top: `calc(4rem + ${headerH}px + 1rem)`, height: `calc(${fillHeight} - 2rem)` }}>
              {map}
              {unplacedNote}
            </div>
          </div>
        )}

        {effectiveView === "map" && (
          <div className="relative -mx-4 mb-6 overflow-hidden border-y border-border sm:mx-0 sm:rounded-xl sm:border" style={{ height: `max(24rem, calc(${fillHeight} - 6rem))` }}>
            {map}
            {unplacedNote}
            {results && results.results.length === 0 && (
              <div className="absolute inset-x-0 top-16 z-[500] mx-auto w-fit rounded-full bg-card px-4 py-2 text-sm font-medium shadow-md">
                No homes in this area
              </div>
            )}
          </div>
        )}
        {effectiveView === "map" && results && results.hasMore && (
          <Pagination page={results.page} total={results.total} pageSize={results.pageSize} hasMore={results.hasMore} approximate={results.approximate} onPage={goPage} />
        )}
      </div>

      {/* Mobile: floating list/map switch */}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center md:hidden">
        <button
          type="button"
          onClick={() => write({ view: effectiveView === "map" ? "list" : "map", page })}
          className="press pointer-events-auto inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {effectiveView === "map" ? <List className="h-4 w-4" aria-hidden="true" /> : <MapIcon className="h-4 w-4" aria-hidden="true" />}
          {effectiveView === "map" ? "Show list" : "Show map"}
        </button>
      </div>
    </div>
  );
}
