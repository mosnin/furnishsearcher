"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Carousel_006 } from "@/components/v1/skiper54";
import { buildSearchUrl, type SearchFilters } from "@/lib/search";
import { intentChips, removeChip } from "@/lib/intent";
import {
  rememberDestination,
  useRecentDestination,
} from "@/components/public-experience/recent-destination";
import { CaretLeft, CaretRight, ArrowUpRight, X } from "@/components/icons";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { homeCollections } from "@/lib/home-collections";
import { selectedArea, areaTitle } from "@/lib/destination-areas";
import { previewOnly } from "@/lib/preview-services";
import { previewCovers } from "@/lib/preview-covers";
import { ListingCard, type ListingCardData } from "@/components/listing-card";
import { ActionLink, Empty } from "@/components/ui-system/primitives";
import { CardSkeleton } from "@/components/public-experience/motion";

const mobileWidth = "(max-width: 760px)";
function subscribeWidth(update: () => void) {
  const query = matchMedia(mobileWidth);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

function HomeRow({
  mobile,
  title,
  homes,
  href,
}: {
  mobile: boolean;
  title: string;
  homes: ListingCardData[];
  href: string;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const id = useId();
  const [position, setPosition] = useState<"start" | "middle" | "end" | "all">(
    "start",
  );

  useEffect(() => {
    const row = strip.current;
    if (!row) return;
    const update = () => {
      const end = row.scrollWidth - row.clientWidth;
      setPosition(
        end < 2
          ? "all"
          : row.scrollLeft <= 1
            ? "start"
            : row.scrollLeft >= end - 1
              ? "end"
              : "middle",
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, [homes.length, mobile]);

  function move(direction: number) {
    const row = strip.current;
    if (!row || row.children.length < 2) return;
    const step =
      row.children[1].getBoundingClientRect().left -
      row.children[0].getBoundingClientRect().left;
    const page = Math.max(1, Math.round(row.clientWidth / step));
    row.scrollBy({
      left: direction * page * step,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  const heading = (
    <h2 id={id}>
      <Link prefetch={false} href={href}>
        {title} <ArrowUpRight size={16} aria-hidden />
      </Link>
    </h2>
  );
  if (mobile && homes.length > 1) {
    return (
      <section className="w-property-showcase" aria-labelledby={id}>
        <Carousel_006 images={homes} label={title} heading={heading} />
      </section>
    );
  }

  return (
    <section className="w-property-showcase" aria-labelledby={id}>
      <header className="w-showcase-header">
        {heading}
        {position !== "all" && homes.length > 1 && (
          <div>
            <button
              className="w-icon-button"
              disabled={position === "start"}
              aria-label={`Previous properties in ${title}`}
              onClick={() => move(-1)}
            >
              <CaretLeft size={18} />
            </button>
            <button
              className="w-icon-button"
              disabled={position === "end"}
              aria-label={`Next properties in ${title}`}
              onClick={() => move(1)}
            >
              <CaretRight size={18} />
            </button>
          </div>
        )}
      </header>
      <div
        className="w-property-strip"
        ref={strip}
        data-count={Math.min(5, homes.length)}
      >
        {homes.map((listing) => (
          <ListingCard key={listing._id} listing={listing} />
        ))}
      </div>
    </section>
  );
}

function CurrentSearch({ filters }: { filters: SearchFilters }) {
  return (
    <nav className="getaway-current-search" aria-label="Your search">
      <button
        type="button"
        className="getaway-all-places"
        onClick={() => rememberDestination(null)}
      >
        All destinations
      </button>
      {intentChips(filters).map((chip) => (
        <button
          key={chip.key}
          className="w-intent-chip"
          aria-label={"Remove " + chip.label}
          onClick={() =>
            rememberDestination(
              chip.key === "place" ? null : removeChip(filters, chip.key),
            )
          }
        >
          {chip.label} <X size={12} aria-hidden />
        </button>
      ))}
    </nav>
  );
}

export default function FeaturedListings() {
  const recent = useRecentDestination();
  return <DestinationRows key={JSON.stringify(recent)} recent={recent} />;
}

function DestinationRows({
  recent,
}: {
  recent: SearchFilters | null | undefined;
}) {
  const mobile = useSyncExternalStore(subscribeWidth, () => matchMedia(mobileWidth).matches, () => false);
  const [pages, setPages] = useState(1);
  const { results, status, loadMore } = usePaginatedQuery(
    api.search.listings,
    recent === undefined ? "skip" : (recent ?? { sort: "newest" }),
    { initialNumItems: 24 },
  );
  // The search service caps each page at 24 rows. A selective tag query can
  // return an empty first page and still have results on subsequent pages.
  // Stop after a bounded number of reads, including sparse and empty pages.
  const more = status === "CanLoadMore" && results.length < (previewOnly ? 96 : 60) && pages < 5;
  useEffect(() => {
    if (more) {
      setPages(pages + 1);
      loadMore(24);
    }
  }, [more, pages, loadMore]);
  if (
    recent === undefined ||
    status === "LoadingFirstPage" ||
    (!results.length && (more || status === "LoadingMore"))
  ) {
    return (
      <section className="w-property-showcase">
        <header className="w-showcase-header" aria-hidden />
        <div className="w-property-strip" role="status">
          <span className="sr-only">Loading rentals…</span>
          {Array.from({ length: 5 }, (_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </section>
    );
  }
  const area = recent && selectedArea(recent);
  const groups = homeCollections(
    previewOnly ? previewCovers(results) : results,
  );
  return (
    <>
      {recent && <CurrentSearch filters={recent} />}
      {!groups.length && (
        <Empty
          title={
            status === "Exhausted"
              ? "No homes match this search"
              : "Explore more homes"
          }
          action={
            <ActionLink href={buildSearchUrl(recent ?? {})}>
              Edit filters
            </ActionLink>
          }
        >
          Try changing your dates or removing a filter.
        </Empty>
      )}
      {groups.map(({ title, homes, filters }) => {
        const tags = [
          ...new Set([...(recent?.tags ?? []), ...(filters.tags ?? [])]),
        ];
        const href = buildSearchUrl({
          ...recent,
          ...filters,
          location: undefined,
          tags,
          city: recent?.city ?? filters.city,
        });
        return <HomeRow mobile={mobile} key={title} title={area?.parent ? areaTitle(area) : title} homes={homes} href={href} />;
      })}
    </>
  );
}
