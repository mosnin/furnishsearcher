"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef, useState, type MouseEvent } from "react";
import { Bath, BedDouble, ChevronLeft, ChevronRight, Heart, ImageOff, MapPin, Star } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { tagLabel } from "@/lib/taxonomy";
import { cn, formatPrice } from "@/lib/utils";

/** Matches the Convex `listingCard` projection; extra fields are optional so older callers still fit. */
export interface ListingCardData {
  _id: string;
  title: string;
  city: string;
  state: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  propertyType: string;
  photos: string[];
  petFriendly?: boolean;
  parkingIncluded?: boolean;
  utilitiesIncluded?: boolean;
  availableFrom?: number;
  minStay?: number;
  tags?: string[];
  featured?: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  lat?: number;
  lng?: number;
}

interface ListingCardProps {
  listing: ListingCardData;
  /** Show the save heart. Omit `onToggleSave` to hide it. */
  saved?: boolean;
  onToggleSave?: (listingId: string) => void;
  /** Highlight (e.g. its map pin is selected). */
  selected?: boolean;
  /** Hover/focus sync with a map. */
  onHoverChange?: (listingId: string | null) => void;
  /** Eager-load the first photo (first row above the fold). */
  priority?: boolean;
  sizes?: string;
  className?: string;
}

const bedLabel = (n: number) => (n === 0 ? "Studio" : `${n} bed${n === 1 ? "" : "s"}`);
const bathLabel = (n: number) => `${n} bath${n === 1 ? "" : "s"}`;

export function ListingCard({
  listing,
  saved = false,
  onToggleSave,
  selected = false,
  onHoverChange,
  priority = false,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  className,
}: ListingCardProps) {
  const photos = (listing.photos ?? []).slice(0, 5);
  const [index, setIndex] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const href = `/listings/${listing._id}`;
  const tags = (listing.tags ?? []).filter((t) => !t.startsWith("system:")).slice(0, 3);

  const go = (e: MouseEvent, dir: 1 | -1) => {
    e.preventDefault();
    e.stopPropagation();
    const el = scroller.current;
    if (!el) return;
    const next = Math.min(photos.length - 1, Math.max(0, index + dir));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    setIndex(next);
  };

  return (
    <article
      onMouseEnter={onHoverChange ? () => onHoverChange(listing._id) : undefined}
      onMouseLeave={onHoverChange ? () => onHoverChange(null) : undefined}
      onFocus={onHoverChange ? () => onHoverChange(listing._id) : undefined}
      className={cn(
        "lift group relative flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm",
        selected ? "border-primary ring-2 ring-primary/30" : "border-border",
        className
      )}
    >
      {/* Photos: native swipe via scroll-snap, arrows on pointer devices. */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {photos.length > 0 ? (
          <div
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget;
              const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
              if (i !== index) setIndex(i);
            }}
            className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {photos.map((src, i) => (
              <Link
                key={`${i}-${src}`}
                href={href}
                tabIndex={-1}
                aria-hidden="true"
                className="relative h-full w-full shrink-0 snap-start overflow-hidden"
              >
                <Image
                  src={src}
                  alt=""
                  fill
                  sizes={sizes}
                  priority={priority && i === 0}
                  loading={priority && i === 0 ? undefined : "lazy"}
                  className="zoom-media object-cover"
                />
              </Link>
            ))}
          </div>
        ) : (
          <Link href={href} tabIndex={-1} aria-hidden="true" className="flex h-full w-full items-center justify-center text-muted-foreground">
            <ImageOff className="h-8 w-8 opacity-40" />
          </Link>
        )}

        {listing.featured && (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-card/95 px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-sm">
            Featured
          </span>
        )}

        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleSave(listing._id);
            }}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${listing.title} from saved` : `Save ${listing.title}`}
            data-active={saved}
            className="pop press absolute right-1.5 top-1.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-card/90 shadow-sm backdrop-blur-sm transition-colors duration-fast hover:bg-card">
              <Heart
                className={cn("h-[18px] w-[18px] transition-colors duration-fast", saved ? "fill-destructive text-destructive" : "text-foreground")}
                aria-hidden="true"
              />
            </span>
          </button>
        )}

        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => go(e, -1)}
              disabled={index === 0}
              aria-label="Previous photo"
              className="press absolute left-2 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-foreground opacity-0 shadow-sm transition-opacity duration-fast focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:invisible group-hover:opacity-100 [@media(hover:hover)]:inline-flex"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => go(e, 1)}
              disabled={index >= photos.length - 1}
              aria-label="Next photo"
              className="press absolute right-2 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 text-foreground opacity-0 shadow-sm transition-opacity duration-fast focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:invisible group-hover:opacity-100 [@media(hover:hover)]:inline-flex"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 flex -translate-x-1/2 gap-1" aria-hidden="true">
              {photos.map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1.5 w-1.5 rounded-full shadow-sm transition-opacity duration-fast",
                    i === index ? "bg-white opacity-100" : "bg-white opacity-60"
                  )}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Body: the title link stretches over the whole body. */}
      <div className="relative flex flex-1 flex-col gap-1.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {listing.city}, {listing.state} · {listing.propertyType}
            </span>
          </p>
          {listing.ratingCount && listing.ratingAvg ? (
            <p className="flex shrink-0 items-center gap-1 text-xs font-medium text-foreground">
              <Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden="true" />
              <span>{listing.ratingAvg.toFixed(1)}</span>
              <span className="text-muted-foreground">({listing.ratingCount})</span>
              <span className="sr-only">
                Rated {listing.ratingAvg.toFixed(1)} out of 5 from {listing.ratingCount} reviews
              </span>
            </p>
          ) : null}
        </div>

        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
          <Link
            href={href}
            className="rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-b-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {listing.title}
          </Link>
        </h3>

        <p className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
            {bedLabel(listing.bedrooms)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Bath className="h-3.5 w-3.5" aria-hidden="true" />
            {bathLabel(listing.bathrooms)}
          </span>
          {listing.minStay ? <span>{listing.minStay}+ mo</span> : null}
        </p>

        {tags.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1" aria-label="Highlights">
            {tags.map((t) => (
              <li key={t} className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                {tagLabel(t)}
              </li>
            ))}
          </ul>
        )}

        <p className="mt-auto pt-2 text-base font-semibold text-foreground">
          {formatPrice(listing.price)}
          <span className="text-sm font-normal text-muted-foreground"> /mo</span>
        </p>
      </div>
    </article>
  );
}

/** Loading placeholder with the same geometry as ListingCard. */
export function ListingCardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-border bg-card shadow-sm", className)} aria-hidden="true">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="flex flex-col gap-2 p-4">
        <Skeleton className="h-3 w-2/5" />
        {/* Two title lines: most titles wrap, so the skeleton matches the loaded card height. */}
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-3 w-1/3" />
        <div className="mt-1 flex gap-1">
          <Skeleton className="h-4 w-14 rounded-full" />
          <Skeleton className="h-4 w-16 rounded-full" />
        </div>
        <Skeleton className="mt-2 h-5 w-24" />
      </div>
    </div>
  );
}

export default ListingCard;
