import { SiteShell } from "@/components/site-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { MarketInsightsSkeleton } from "@/components/marketing/market-insights";
import { SITE } from "@/lib/site";

/** Mirrors the page structure so the layout does not jump on load. */
export default function Loading() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Market insights"
        title="Furnished rental prices, from real listings"
        description={`Average advertised monthly rent, property types and amenities, calculated from active listings on ${SITE.name}.`}
      />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <MarketInsightsSkeleton />
      </div>
    </SiteShell>
  );
}
