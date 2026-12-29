"use client";
import { previewOnly } from "@/lib/preview-services";
import { rememberDestination } from "@/components/public-experience/recent-destination";
import { describeIntent } from "@/lib/intent";
import { areaTitle, selectedArea } from "@/lib/destination-areas";
import { useState, useMemo, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import Link from "next/link";
import {
  MagnifyingGlass,
  SlidersHorizontal,
  MapTrifold,
  ListBullets,
  Columns,
  BookmarkSimple,
} from "@/components/icons";
import { Switch } from "@base-ui/react/switch";
import { toast } from "sonner";
import { useRentalSearch } from "@/components/use-rental-search";
import LeafletMap from "@/components/leaflet-map";
import type { MapListing } from "@/components/map-view";
import { radiusBounds } from "@/lib/geo";
import type { Bounds } from "@/lib/geo";
import { LocationSearch } from "@/components/location-search";
import {
  parseSearchParams,
  buildSearchUrl,
  type SearchFilters,
} from "@/lib/search";
import { ListingCard } from "@/components/listing-card";
import { ListingFilters } from "@/components/listing-filters";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useSearchAppearance } from "@/components/use-listing-observation";
import { AppliedSearchSummary } from "@/components/applied-search-summary";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
import {
  CardSkeletonGrid,
  NumberPop,
  useReveal,
} from "@/components/public-experience/motion";
import { cn } from "@/lib/utils";

type Listing = FunctionReturnType<typeof api.search.listings>["page"][number];
type ViewMode = "list" | "map" | "split";
const PAGE = 24;
const date = (value?: number) =>
  value === undefined ? "" : new Date(value).toISOString().slice(0, 10);
const shortDate = (value: number) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const SORTS: { value: NonNullable<SearchFilters["sort"]>; label: string }[] = [
  { value: "recommended", label: "Recommended" },
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "most_viewed", label: "Most viewed" },
];

function listingPath(listing: Listing, occupants?: number) {
  const stay = new URLSearchParams();
  if (listing.matchedMoveIn !== undefined && listing.matchedMoveOut !== undefined) {
    stay.set("moveIn", date(listing.matchedMoveIn));
    stay.set("moveOut", date(listing.matchedMoveOut));
  }
  if (occupants) stay.set("occupants", String(occupants));
  return `/listings/${listing._id}${stay.size ? `?${stay}` : ""}`;
}

function SearchPageInner() {
  const params = useSearchParams(),
    router = useRouter();
  const query = params.toString();
  const parsed = useMemo(() => {
    try {
      return {
        filters: parseSearchParams(new URLSearchParams(query)),
        error: "",
      };
    } catch (error) {
      return {
        filters: {} as SearchFilters,
        error: errorMessage(error, "Invalid search."),
      };
    }
  }, [query]);
  const applied = parsed.filters;
  useEffect(() => {
    if (!parsed.error && !applied.mapBounds && applied.nearLatitude === undefined)
      rememberDestination(applied);
  }, [applied, parsed.error]);
  const [draft, setDraft] = useState(applied),
    [error, setError] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("split"),
    [selectedListingId, setSelectedListingId] = useState<string | null>(null),
    [showFilters, setShowFilters] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false),
    [saveName, setSaveName] = useState(""),
    [emailAlerts, setEmailAlerts] = useState(false),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft(applied);
    setError("");
    setSelectedListingId(null);
  }, [query]);
  // Phones start with the list: the map is one tap away instead of below
  // every card (05 /search, mobile map placement).
  useEffect(() => {
    if (window.matchMedia("(max-width: 760px)").matches) setViewMode("list");
  }, []);
  const { isLoaded, isSignedIn } = useAuthState();
  const user = useCurrentAccount();
  const save = useMutation(api.savedSearches.save);
  const recommendationsReady = useQuery(api.recommendations.status);
  const mapIndexReady = useQuery(api.geo.indexStatus);
  const preparingMap =
    !!(applied.mapBounds || applied.nearLatitude !== undefined) &&
    !mapIndexReady;
  const preparingRecommendations =
    applied.sort === "recommended" && !recommendationsReady;
  const {
    results: listings,
    status,
    loadMore,
  } = useRentalSearch(
    applied,
    !!parsed.error || preparingRecommendations || preparingMap,
  );
  function apply() {
    try {
      const filters: SearchFilters = { ...draft };
      if (filters.moveIn === undefined || filters.moveOut === undefined) {
        filters.moveIn = undefined;
        filters.moveOut = undefined;
        filters.flexibleDays = undefined;
      }
      router.push(buildSearchUrl(filters));
      setError("");
      setShowFilters(false);
    } catch (err) {
      setError(errorMessage(err, "Check your search fields."));
    }
  }
  const go = (filters: SearchFilters) => {
    try {
      router.push(buildSearchUrl(filters));
    } catch (err) {
      setError(errorMessage(err, "Check your search fields."));
    }
  };
  const area = selectedArea(applied);
  const locationLabel = applied.propertyGroupId
    ? "Rental spaces at this property"
    : applied.propertyId
      ? `Property ${applied.propertyId}`
      : applied.nearLabel ||
        (applied.mapBounds ? "Selected map area" : undefined) ||
        applied.location ||
        (area && (area.parent || !applied.city) ? areaTitle(area) : undefined) ||
        describeIntent({ city: applied.city, state: applied.state }) ||
        "All locations";
  const [viewport, setViewport] = useState<Bounds | null>(null);
  const mapListings: MapListing[] = useMemo(
    () =>
      listings.flatMap((l) =>
        l.mapLatitude !== undefined && l.mapLongitude !== undefined
          ? [
              {
                id: l._id,
                title: l.title,
                price: l.price,
                lat: l.mapLatitude,
                lng: l.mapLongitude,
                city: l.city,
                state: l.state,
                bedrooms: l.bedrooms,
                bathrooms: l.bathrooms,
                photos: l.photos,
                href: listingPath(l, applied.occupants),
              },
            ]
          : [],
      ),
    [listings, applied.occupants],
  );
  const more = status === "CanLoadMore",
    loading =
      (status === "LoadingFirstPage" ||
        preparingRecommendations ||
        preparingMap) &&
      !parsed.error;
  // Criteria only the Filters dialog sets; the badge counts them.
  const filterCount =
    (applied.propertyTypes?.length ?? 0) +
    (applied.amenities?.length ?? 0) +
    (applied.tags?.length ?? 0) +
    Number(
      applied.minPrice !== undefined || applied.maxPrice !== undefined,
    ) +
    Number(applied.bedrooms !== undefined) +
    Number(applied.bathrooms !== undefined) +
    Number(applied.petFriendly !== undefined) +
    Number(applied.utilitiesIncluded !== undefined) +
    Number(applied.parkingIncluded !== undefined) +
    Number(applied.nearLatitude !== undefined);
  const hasTerms = !!(applied.text || applied.tags?.length);
  const loadControl = (
    <div className="w-load-more">
      {more && (
        <button
          type="button"
          className="w-outline-pill"
          onClick={() => loadMore(PAGE)}
        >
          {listings.length ? "Load more matches" : "Continue searching"}
        </button>
      )}
      {status === "LoadingMore" && (
        <p role="status">Searching more properties…</p>
      )}
      {more && <p>More properties remain to be checked against your search.</p>}
    </div>
  );
  const grid = (
    <>
      <ListingsGrid
        listings={listings}
        occupants={applied.occupants}
        loading={loading}
        exhausted={status === "Exhausted"}
        selectedId={selectedListingId}
        onSelect={(id) => {
          setSelectedListingId(id);
          // The list view has no map: "Show on map" opens it (phones start here).
          if (id && viewMode === "list") setViewMode("map");
        }}
        onClear={() =>
          go({
            location: applied.location,
            city: applied.city,
            state: applied.state,
            moveIn: applied.moveIn,
            moveOut: applied.moveOut,
            flexibleDays: applied.flexibleDays,
            occupants: applied.occupants,
          })
        }
        canClear={filterCount > 0 || !!applied.text}
        columns={viewMode === "list" ? 4 : 3}
      />
      {loadControl}
    </>
  );
  return (
    <div className="public-results min-h-screen flex flex-col">
      <div className="w-search-tools">
        <button
          className="w-filter-trigger"
          aria-expanded={showFilters}
          data-count={filterCount || undefined}
          aria-label={
            filterCount ? `Filters, ${filterCount} applied` : "Filters"
          }
          onClick={() => setShowFilters(true)}
        >
          <SlidersHorizontal size={18} aria-hidden />
          <span>Filters</span>
        </button>
        <div className="w-search-actions">
          <label className="w-sort">
            <span>Sort</span>
            <select
              aria-label="Sort results"
              value={applied.sort ?? "newest"}
              disabled={!!parsed.error}
              onChange={(e) =>
                go({
                  ...applied,
                  sort: e.target.value as SearchFilters["sort"],
                })
              }
            >
              {SORTS.map((sort) => (
                <option
                  key={sort.value}
                  value={sort.value}
                  disabled={sort.value === "recommended" && !recommendationsReady}
                >
                  {sort.value === "newest" && hasTerms
                    ? "Best match"
                    : sort.label}
                </option>
              ))}
            </select>
          </label>
          {!parsed.error && (!user || user.role === "tenant") && (
            <button
              type="button"
              className="w-save-search"
              disabled={!isLoaded || (isSignedIn && user === undefined)}
              onClick={() => {
                if (!user) {
                  router.push(
                    `/sign-in?redirect=${encodeURIComponent(buildSearchUrl(applied))}`,
                  );
                  return;
                }
                setSaveName(
                  locationLabel === "All locations" ? "My search" : locationLabel,
                );
                setSaveOpen(true);
              }}
            >
              <BookmarkSimple size={16} aria-hidden="true" />
              <span className="w-save-search-label">Save search</span>
            </button>
          )}
          <div className="w-view-controls" data-mode={viewMode} role="group" aria-label="Results view">
            {(["list", "split", "map"] as const).map((mode) => (
              <button
                key={mode}
                aria-label={`${mode} view`}
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
                title={mode === "split" ? "List and map" : `${mode[0].toUpperCase()}${mode.slice(1)} only`}
              >
                {mode === "map" ? (
                  <MapTrifold size={17} />
                ) : mode === "list" ? (
                  <ListBullets size={17} />
                ) : (
                  <Columns size={18} aria-hidden />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
      <Dialog open={showFilters} onOpenChange={setShowFilters}>
        <DialogContent className="w-filter-dialog">
          <DialogHeader>
            <DialogTitle>Filters</DialogTitle>
            <DialogDescription className="sr-only">
              Refine your monthly rental search.
            </DialogDescription>
          </DialogHeader>
          <div className="w-filter-scroll scroll-fade-y">
            <LocationSearch
              filters={applied}
              onChange={(filters) => {
                setShowFilters(false);
                go(filters);
              }}
            />
            <ListingFilters
              filters={draft}
              onFilterChange={setDraft}
              prices={listings.map((l) => l.price)}
            />
            {listings.length > 0 && (
              <p className="w-filter-note">
                The map shows approximate areas for {mapListings.length} of{" "}
                {listings.length} matches shown. Pins may group nearby rentals.
                Distances use these approximate areas, not travel routes.
              </p>
            )}
          </div>
          <div className="w-filter-footer">
            <button
              className="w-text-button"
              onClick={() =>
                setDraft({
                  location: applied.location,
                  city: applied.city,
                  state: applied.state,
                  propertyId: applied.propertyId,
                  moveIn: applied.moveIn,
                  moveOut: applied.moveOut,
                  flexibleDays: applied.flexibleDays,
                  occupants: applied.occupants,
                  text: applied.text,
                  sort: applied.sort,
                })
              }
            >
              Clear all
            </button>
            <button className="w-black-button" onClick={apply}>
              Show results
            </button>
          </div>
        </DialogContent>
      </Dialog>
      {!parsed.error && (
        <AppliedSearchSummary filters={applied} onChange={go} />
      )}
      {(error || parsed.error) && (
        <p role="alert" className="w-search-error w-results-note">
          {error || parsed.error} <Link href="/search">Clear search</Link>
        </p>
      )}
      <div className="public-results-header mx-auto w-full flex items-center justify-between gap-3">
        <div>
          <h1>
            {loading ? (
              "Searching…"
            ) : (
              <>
                <NumberPop value={listings.length} />
                {more || status === "LoadingMore" ? "+ " : " "}
                {listings.length === 1 && !more ? "match" : "matches"}
              </>
            )}
            <span className="w-results-place">
              {" "}
              ·{" "}
              {locationLabel === "All locations" &&
              (hasTerms || applied.propertyTypes?.length)
                ? describeIntent(applied)
                : locationLabel}
            </span>
          </h1>
          {applied.moveIn !== undefined && (
            <p className="w-results-dates">
              {shortDate(applied.moveIn)} – {shortDate(applied.moveOut!)}
              {applied.flexibleDays
                ? ` · ±${applied.flexibleDays} days`
                : " · Exact dates"}
            </p>
          )}
        </div>
      </div>
      {preparingMap && (
        <p className="w-results-note" role="status">
          Preparing map search. You can use a list search while it finishes.
        </p>
      )}
      {applied.sort === "recommended" && (
        <p className="w-results-note" role="status">
          {preparingRecommendations
            ? "Preparing recommended order. You can use another sort while it finishes."
            : "Matching rentals ordered by measured reply history, then recency. New rentals start with a neutral score."}
        </p>
      )}
      <main className="public-results-main flex-1 mx-auto w-full">
        {viewMode === "list" ? (
          grid
        ) : (
          <>
            <div className="w-search-split" data-mode={viewMode}>
              {viewMode === "split" && (
                <div className="w-search-cards">{grid}</div>
              )}
              <div className="w-search-map">
                <div className="w-map-tools">
                  <button
                    type="button"
                    className="w-map-button"
                    disabled={!viewport}
                    onClick={() =>
                      viewport &&
                      go({
                        ...applied,
                        mapBounds: viewport,
                        city: undefined,
                        state: undefined,
                        location: undefined,
                        propertyId: undefined,
                      })
                    }
                  >
                    <MagnifyingGlass size={15} />
                    Search this area
                  </button>
                  {applied.mapBounds && (
                    <button
                      type="button"
                      className="w-map-button"
                      onClick={() => go({ ...applied, mapBounds: undefined })}
                    >
                      Clear map area
                    </button>
                  )}
                </div>
                <LeafletMap
                  observeSearch
                  fitKey={query}
                  bounds={
                    applied.mapBounds ??
                    (applied.nearLatitude !== undefined
                      ? radiusBounds(
                          {
                            latitude: applied.nearLatitude,
                            longitude: applied.nearLongitude!,
                          },
                          applied.radiusMiles!,
                        )
                      : undefined)
                  }
                  reference={
                    applied.nearLatitude !== undefined
                      ? {
                          latitude: applied.nearLatitude,
                          longitude: applied.nearLongitude!,
                        }
                      : undefined
                  }
                  onViewport={setViewport}
                  listings={mapListings}
                  selectedId={selectedListingId}
                  onSelectListing={setSelectedListingId}
                />
              </div>
            </div>
            {viewMode === "map" && loadControl}
          </>
        )}
      </main>
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="w-save-dialog">
          <DialogHeader>
            <DialogTitle>Save this search</DialogTitle>
            <DialogDescription>
              Every applied filter is saved, including dates, amenities and
              sorting.{!previewOnly && " Alerts check the same criteria."}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user) return;
              setSaving(true);
              try {
                await save({
                  ...applied,
                  userId: user._id,
                  name: saveName,
                  emailAlerts,
                });
                setSaveOpen(false);
                toast.success("Search saved");
              } catch (err) {
                toast.error(errorMessage(err, "Unable to save search."));
              } finally {
                setSaving(false);
              }
            }}
          >
            <label className="w-field">
              Search name
              <input
                required
                maxLength={100}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
              />
            </label>
            {!previewOnly && (
              <label className="w-switch-row">
                <span>
                  Email me about new matches
                  <small>A message when a new rental fits this search.</small>
                </span>
                <Switch.Root
                  className="w-switch"
                  checked={emailAlerts}
                  onCheckedChange={setEmailAlerts}
                >
                  <Switch.Thumb className="w-switch-thumb" />
                </Switch.Root>
              </label>
            )}
            <button className="w-black-button" disabled={saving}>
              {saving ? "Saving…" : "Save search"}
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="public-results-main">
          <CardSkeletonGrid count={6} columns={3} label="Loading search…" />
        </div>
      }
    >
      <SearchPageInner />
    </Suspense>
  );
}
function ListingsGrid({
  listings,
  occupants,
  loading,
  exhausted,
  selectedId,
  onSelect,
  onClear,
  canClear,
  columns,
}: {
  listings: Listing[];
  occupants?: number;
  loading: boolean;
  exhausted: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClear: () => void;
  canClear: boolean;
  columns: number;
}) {
  if (loading)
    return (
      <CardSkeletonGrid
        count={6}
        columns={columns}
        className="w-results-skeleton"
      />
    );
  if (!listings.length)
    return (
      <div className="w-search-empty">
        <MagnifyingGlass size={32} />
        <h2>
          {exhausted
            ? "No matching rentals"
            : "No matches in the properties checked yet"}
        </h2>
        <p>
          {exhausted
            ? "Try other dates, a wider area or fewer filters."
            : "Continue searching to check more properties."}
        </p>
        {exhausted && canClear && (
          <button type="button" className="w-black-button" onClick={onClear}>
            Clear filters
          </button>
        )}
      </div>
    );
  return (
    <div
      className={cn("w-results-grid", columns === 4 && "w-results-grid--wide")}
    >
      {listings.map((l, index) => (
        <SearchListingCard
          key={l._id}
          listing={l}
          occupants={occupants}
          appended={index >= PAGE}
          selected={selectedId === l._id}
          onSelect={() => onSelect(selectedId === l._id ? null : l._id)}
        />
      ))}
    </div>
  );
}
function SearchListingCard({
  listing,
  occupants,
  selected,
  onSelect,
  appended,
}: {
  listing: Listing;
  occupants?: number;
  selected: boolean;
  onSelect: () => void;
  appended: boolean;
}) {
  const appearanceRef = useSearchAppearance(listing._id);
  const revealRef = useReveal<HTMLElement>();
  return (
    <article
      ref={(node) => {
        appearanceRef.current = node;
        // Only results appended by "load more" settle in (01 section 12).
        if (appended) revealRef.current = node;
      }}
      className={cn("w-search-result", appended && "t-reveal")}
      data-selected={selected}
    >
      <ListingCard
        listing={listing}
        href={listingPath(listing, occupants)}
      />
      {listing.matchedMoveIn !== undefined && (
        <p className="w-matched-stay">
          Available {shortDate(listing.matchedMoveIn)} –{" "}
          {shortDate(listing.matchedMoveOut!)}
        </p>
      )}
      {listing.distanceMiles !== undefined && (
        <p className="w-matched-stay">
          About {listing.distanceMiles.toFixed(1)} miles from your reference
        </p>
      )}
      {listing.mapLatitude !== undefined && (
        <button className="w-show-on-map" aria-pressed={selected} onClick={onSelect}>
          {selected ? "Shown on map" : "Show on map"}
        </button>
      )}
    </article>
  );
}
