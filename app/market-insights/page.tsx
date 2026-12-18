import { SiteShell } from "@/components/site-shell";
import { PageHero } from "@/components/marketing/page-hero";
import { MarketInsightsLive } from "@/components/marketing/market-insights-live";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/market-insights",
  title: "Market insights",
  description: `Average monthly rent, property types and amenities across active furnished listings on ${SITE.name}.`,
});

export default function MarketInsightsPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Market insights"
        title="Furnished rental prices, from real listings"
        description={`Average advertised monthly rent, property types and amenities, calculated from active listings on ${SITE.name}.`}
      />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <MarketInsightsLive />
      </div>
    </SiteShell>
  );
}
