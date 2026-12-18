"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { ArrowRight, Home } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { ListingCard, ListingCardSkeleton, type ListingCardData } from "@/components/listing-card";
import { Reveal } from "@/components/motion";
import { SectionHeader } from "@/components/home/section-header";

const SIZES = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw";

/** Presentational: `listings` undefined = loading, [] = empty. */
export function FeaturedListingsView({ listings }: { listings: ListingCardData[] | undefined }) {
  return (
    <section aria-labelledby="featured-title" className="bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeader
          id="featured-title"
          eyebrow="Featured and newly listed"
          title="Homes ready for your next month"
          action={
            listings && listings.length > 0 ? (
              <Button asChild variant="outline" className="press group">
                <Link href="/search?sort=newest">
                  See all homes
                  <ArrowRight className="ml-1.5 h-4 w-4 transition-transform duration-base ease-out-expo group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </Button>
            ) : null
          }
        />

        {listings === undefined ? (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading homes">
            {Array.from({ length: 4 }).map((_, i) => (
              <ListingCardSkeleton key={i} />
            ))}
          </div>
        ) : listings.length === 0 ? (
          <div className="mt-8 flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
              <Home className="h-5 w-5" aria-hidden />
            </span>
            <p className="mt-4 text-[15px] font-semibold text-foreground">No homes are listed yet</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">Hosts are adding their first homes. Join the waitlist and we will tell you when your city opens up.</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Button asChild className="press">
                <Link href="/waitlist">Join the waitlist</Link>
              </Button>
              <Button asChild variant="outline" className="press">
                <Link href="/list-your-property">List your property</Link>
              </Button>
            </div>
          </div>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {listings.slice(0, 8).map((l, i) => (
              <Reveal as="li" key={l._id} index={i % 4}>
                <ListingCard listing={l} sizes={SIZES} />
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Connected: api.listings.getFeatured (featured first, padded with the newest active homes). */
export default function FeaturedListings() {
  const listings = useQuery(api.listings.getFeatured, {});
  return <FeaturedListingsView listings={listings} />;
}
