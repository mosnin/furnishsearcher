import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { SectionHeader } from "@/components/home/section-header";
import { TOP_CITIES, STATES } from "@/lib/cities";
import { CityDirectory } from "./city-directory";

export const metadata: Metadata = {
  title: "Furnished rentals by city",
  description: `Browse furnished monthly rentals by city. ${TOP_CITIES.length} cities across ${STATES.length} states, each linking straight to search.`,
  alternates: { canonical: "/cities" },
};

export default function CitiesPage() {
  return (
    <SiteShell>
      <div className="border-b border-border bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <SectionHeader
            as="h1"
            eyebrow="Cities"
            title="Find furnished homes by city"
            description="Pick a city to see homes there, or search any place by describing the stay you want. Not seeing your city? Search still works anywhere hosts have listed."
          />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <CityDirectory cities={TOP_CITIES} />
      </div>
    </SiteShell>
  );
}
