import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion";
import { SectionHeader } from "@/components/home/section-header";
import { TOP_CITIES, type City } from "@/lib/cities";

export const cityHref = (c: Pick<City, "name" | "stateCode">) =>
  `/search?city=${encodeURIComponent(c.name)}&state=${encodeURIComponent(c.stateCode)}`;

/** A single city link tile. Server-renderable. */
export function CityTile({ city, index = 0 }: { city: City; index?: number }) {
  return (
    <Reveal as="li" index={index}>
      <Link
        href={cityHref(city)}
        className="lift press group flex min-h-[64px] items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
          <MapPin className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-foreground">{city.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{city.state}</span>
        </span>
        <ArrowRight
          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-base ease-out-expo group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>
    </Reveal>
  );
}

/** Homepage section: popular cities (static list in lib/cities.ts) linking to search. */
export default function TopCities({ limit = 12 }: { limit?: number }) {
  const cities = TOP_CITIES.filter((c) => c.popular).slice(0, limit);
  return (
    <section aria-labelledby="cities-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
      <SectionHeader
        id="cities-title"
        eyebrow="Top cities"
        title="Popular places for monthly stays"
        action={
          <Button asChild variant="outline" className="press">
            <Link href="/cities">All cities</Link>
          </Button>
        }
      />
      <ul className="mt-8 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {cities.map((c, i) => (
          <CityTile key={`${c.name}-${c.stateCode}`} city={c} index={i % 4} />
        ))}
      </ul>
    </section>
  );
}
