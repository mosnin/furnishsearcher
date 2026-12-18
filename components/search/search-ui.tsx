"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight, LayoutGrid, Map as MapIcon, Columns2, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ListingCard, ListingCardSkeleton, type ListingCardData } from "@/components/listing-card";
import { Reveal } from "@/components/motion";
import { TOP_CITIES } from "@/lib/cities";
import type { IntentChip, SearchIntent } from "@/lib/intent";
import { cn } from "@/lib/utils";
import type { SearchSort, SearchView } from "./search-params";

// ---------------------------------------------------------------------------
// Sort + view
// ---------------------------------------------------------------------------

const SORTS: { value: SearchSort | "relevance"; label: string }[] = [
  { value: "relevance", label: "Best match" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
];

export function SortSelect({ value, onChange }: { value?: SearchSort; onChange: (v: SearchSort | undefined) => void }) {
  return (
    <Select value={value ?? "relevance"} onValueChange={(v) => onChange(v === "relevance" ? undefined : (v as SearchSort))}>
      <SelectTrigger aria-label="Sort results" className="press h-9 w-auto shrink-0 gap-1.5 rounded-full px-3.5 text-[13px] font-medium">
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {SORTS.map((s) => (
          <SelectItem key={s.value} value={s.value}>
            {s.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const VIEWS: { value: SearchView; label: string; icon: typeof LayoutGrid; desktopOnly?: boolean }[] = [
  { value: "list", label: "List", icon: LayoutGrid },
  { value: "split", label: "Split", icon: Columns2, desktopOnly: true },
  { value: "map", label: "Map", icon: MapIcon },
];

export function ViewToggle({ value, onChange, className }: { value: SearchView; onChange: (v: SearchView) => void; className?: string }) {
  return (
    <div role="group" aria-label="Results view" className={cn("inline-flex shrink-0 rounded-full border border-border bg-card p-0.5", className)}>
      {VIEWS.map(({ value: v, label, icon: Icon, desktopOnly }) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn(
            "press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors duration-fast",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            desktopOnly && "hidden lg:inline-flex",
            value === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export function ResultCount({ total, approximate, loading }: { total?: number; approximate?: boolean; loading?: boolean }) {
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {loading || total === undefined ? (
        <span className="text-shimmer">Finding homes…</span>
      ) : (
        <>
          <span className="font-semibold text-foreground">
            {total.toLocaleString("en-US")}
            {approximate ? "+" : ""}
          </span>{" "}
          home{total === 1 && !approximate ? "" : "s"}
        </>
      )}
    </p>
  );
}

export function ResultsGrid({
  listings,
  columns = "list",
  savedSet,
  onToggleSave,
  selectedId,
  onHoverChange,
}: {
  listings: ListingCardData[];
  columns?: "list" | "split";
  savedSet?: ReadonlySet<string>;
  onToggleSave?: (id: string) => void;
  selectedId?: string | null;
  onHoverChange?: (id: string | null) => void;
}) {
  return (
    <ul
      className={cn(
        "grid gap-5",
        columns === "list" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" : "grid-cols-1 sm:grid-cols-2"
      )}
    >
      {listings.map((l, i) => (
        <Reveal as="li" key={l._id} index={i % 8}>
          <ListingCard
            listing={l}
            priority={i < 4}
            saved={savedSet?.has(l._id)}
            onToggleSave={onToggleSave}
            selected={selectedId === l._id}
            onHoverChange={onHoverChange}
            sizes={columns === "list" ? "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"}
            className="h-full"
          />
        </Reveal>
      ))}
    </ul>
  );
}

export function ResultsGridSkeleton({ count = 8, columns = "list" }: { count?: number; columns?: "list" | "split" }) {
  return (
    <ul
      aria-hidden="true"
      className={cn("grid gap-5", columns === "list" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" : "grid-cols-1 sm:grid-cols-2")}
    >
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <ListingCardSkeleton />
        </li>
      ))}
    </ul>
  );
}

export function Pagination({
  page,
  total,
  pageSize,
  hasMore,
  approximate,
  onPage,
}: {
  page: number;
  total: number;
  pageSize: number;
  hasMore: boolean;
  approximate?: boolean;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1 && !hasMore) return null;
  const windowed = Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1);
  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-1.5 pt-8">
      <Button variant="outline" size="icon" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page" className="press h-11 w-11">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </Button>
      {windowed.map((p, i) => (
        <span key={p} className="flex items-center gap-1.5">
          {i > 0 && p - windowed[i - 1] > 1 && <span className="px-1 text-muted-foreground" aria-hidden="true">…</span>}
          <Button
            variant={p === page ? "default" : "ghost"}
            onClick={() => onPage(p)}
            aria-current={p === page ? "page" : undefined}
            aria-label={`Page ${p}`}
            className="press h-11 min-w-11 px-3"
          >
            {p}
          </Button>
        </span>
      ))}
      {approximate && hasMore && page >= pages && <span className="px-1 text-muted-foreground">…</span>}
      <Button variant="outline" size="icon" onClick={() => onPage(page + 1)} disabled={!hasMore} aria-label="Next page" className="press h-11 w-11">
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

/** Popular cities near the searched place (same state first), excluding the current city. */
export function nearbyCities(intent: SearchIntent, limit = 6) {
  const sameState = intent.state ? TOP_CITIES.filter((c) => c.stateCode === intent.state && c.name !== intent.city) : [];
  const popular = TOP_CITIES.filter((c) => c.popular && c.name !== intent.city && !sameState.includes(c));
  return [...sameState, ...popular].slice(0, limit);
}

export function SearchEmptyState({
  chips,
  intent,
  onRemoveChip,
  onReset,
  cityHref,
}: {
  chips: IntentChip[];
  intent: SearchIntent;
  onRemoveChip: (key: IntentChip["key"]) => void;
  onReset: () => void;
  cityHref: (city: string, state: string) => string;
}) {
  const cities = nearbyCities(intent);
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <SearchX className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-foreground">No homes match all of that yet</h2>
      <p className="mt-1 text-sm text-muted-foreground">Try dropping a filter or looking in a nearby city.</p>
      {chips.length > 0 && (
        <div className="mt-6 w-full">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Drop a filter</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {chips.map((c, i) => (
              <li key={c.key} className="chip-in" style={{ ["--i" as string]: i }}>
                <button
                  type="button"
                  onClick={() => onRemoveChip(c.key)}
                  className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-[13px] font-medium text-foreground transition-colors duration-fast hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  {c.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {cities.length > 0 && (
        <div className="mt-6 w-full">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {intent.state ? "Nearby cities" : "Popular cities"}
          </p>
          <ul className="flex flex-wrap justify-center gap-2">
            {cities.map((c) => (
              <li key={`${c.name}-${c.stateCode}`}>
                <Link
                  href={cityHref(c.name, c.stateCode)}
                  className="press inline-flex h-9 items-center rounded-full bg-secondary px-3.5 text-[13px] font-medium text-secondary-foreground transition-colors duration-fast hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {c.name}, {c.stateCode}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Button onClick={onReset} className="press mt-8">
        Clear all filters
      </Button>
    </div>
  );
}
