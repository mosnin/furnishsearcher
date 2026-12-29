"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CaretLeft, CaretRight } from "@/components/icons";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { homeCollections } from "@/lib/home-collections";
import { previewOnly } from "@/lib/preview-services";
import { previewCovers } from "@/lib/preview-covers";
import { ListingCard, type ListingCardData } from "@/components/listing-card";
import { ActionLink, Empty } from "@/components/ui-system/primitives";
import { CardSkeleton } from "@/components/public-experience/motion";

function HomeRow({ title, homes }: { title: string; homes: ListingCardData[] }) {
  const strip = useRef<HTMLDivElement>(null);
  const id = useId();
  const [position, setPosition] = useState<"start" | "middle" | "end" | "all">("start");

  useEffect(() => {
    const row = strip.current;
    if (!row) return;
    const update = () => {
      const end = row.scrollWidth - row.clientWidth;
      setPosition(end < 2 ? "all" : row.scrollLeft <= 1 ? "start" : row.scrollLeft >= end - 1 ? "end" : "middle");
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, [homes.length]);

  function move(direction: number) {
    const row = strip.current;
    if (!row) return;
    const step = row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    const page = Math.max(1, Math.round(row.clientWidth / step));
    row.scrollBy({
      left: direction * page * step,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }

  return (
    <section className="w-property-showcase" aria-labelledby={id}>
      <header className="w-showcase-header">
        <h2 id={id}>{title}</h2>
        {position !== "all" && homes.length > 1 && (
          <div>
            <button className="w-icon-button" disabled={position === "start"}
              aria-label={`Previous properties in ${title}`} onClick={() => move(-1)}><CaretLeft size={18} /></button>
            <button className="w-icon-button" disabled={position === "end"}
              aria-label={`Next properties in ${title}`} onClick={() => move(1)}><CaretRight size={18} /></button>
          </div>
        )}
      </header>
      <div className="w-property-strip" ref={strip}>
        {homes.map((listing) => <ListingCard key={listing._id} listing={listing} />)}
      </div>
    </section>
  );
}

export default function FeaturedListings() {
  const { results, status } = usePaginatedQuery(api.search.listings, { sort: "newest" }, { initialNumItems: 36 });
  if (status === "LoadingFirstPage") {
    return (
      <section className="w-property-showcase">
        <header className="w-showcase-header"><h2>New listings</h2></header>
        <div className="w-property-strip" role="status">
          <span className="sr-only">Loading rentals…</span>
          {Array.from({ length: 5 }, (_, i) => <CardSkeleton key={i} />)}
        </div>
      </section>
    );
  }
  if (!results.length) {
    return (
      <Empty title="No rentals available" action={<ActionLink href="/search">Search all rentals</ActionLink>}>
        Try another destination or list your furnished property.
      </Empty>
    );
  }
  return homeCollections(previewOnly ? previewCovers(results) : results)
    .map(row => <HomeRow key={row.title} {...row} />);
}
