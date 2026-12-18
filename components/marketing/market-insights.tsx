"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { BarChart3, Building2, DollarSign, MapPin, Users } from "lucide-react";
import { Reveal } from "@/components/motion";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatPrice } from "@/lib/utils";
import type { CityPrice } from "./market-insights-charts";

export type { CityPrice };

const CityPriceChart = dynamic(() => import("./market-insights-charts"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-lg" />,
});

export interface MarketData {
  prices: CityPrice[];
  stats: { totalListings: number; totalLandlords: number; avgPrice: number; cities: number; approximate: boolean };
  types: { type: string; count: number }[];
  amenities: { amenity: string; count: number }[];
}

const CHART_CITIES = 12;
/** Chart height for n city rows; shared by the chart wrapper and the skeleton so nothing shifts on load. */
const chartHeight = (n: number) => Math.max(200, n * 36 + 40);

function StatCard({ icon: Icon, label, value, sub }: { icon: typeof DollarSign; label: string; value: string; sub?: string }) {
  return (
    <div className="h-full rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden />
        {label}
      </div>
      <p className="mt-2 truncate text-2xl font-semibold tabular-nums tracking-tight text-foreground">{value}</p>
      {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function Card({ title, description, children, className }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6", className)}>
      <h2 className="font-semibold text-foreground">{title}</h2>
      {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** Proportional bar list rendered with plain HTML (accessible, no chart library). */
function BarList({ rows, total }: { rows: { label: string; count: number }[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-foreground">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {r.count}
              {total > 0 ? <span className="ml-1 text-xs">({Math.round((r.count / total) * 100)}%)</span> : null}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${r.count / max})` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
        <BarChart3 className="h-6 w-6" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-foreground">Not enough listings yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Market insights appear once hosts have published active listings. Check back soon, or list your own home.
      </p>
      <Link
        href="/list-your-property"
        className="press mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition-colors duration-fast hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        List your property
      </Link>
    </div>
  );
}

/** Loading layout that mirrors the loaded view. */
export function MarketInsightsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading market insights" className="space-y-8">
      <Skeleton className="h-5 w-full max-w-2xl" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-3 h-7 w-28" />
            <Skeleton className="mt-2 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="mt-2 h-4 w-72" />
          <Skeleton className="mt-6 w-full rounded-lg" style={{ height: chartHeight(CHART_CITIES) }} />
        </div>
        <div className="space-y-6">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-6 shadow-sm">
              <Skeleton className="h-5 w-40" />
              <div className="mt-6 space-y-4">
                {Array.from({ length: 4 }).map((__, j) => (
                  <div key={j}>
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="mt-2 h-2 w-full rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Presentational market insights. `data` undefined renders the skeleton. */
export function MarketInsightsView({ data }: { data: MarketData | undefined }) {
  if (!data) return <MarketInsightsSkeleton />;
  const { prices, stats, types, amenities } = data;
  if (stats.totalListings === 0) return <EmptyState />;

  const chartData = prices.slice(0, CHART_CITIES);
  const mostListed = [...prices].sort((a, b) => b.count - a.count).slice(0, 8);
  const sampleNote = stats.approximate
    ? "Based on the 500 most recently published active listings."
    : `Based on all ${stats.totalListings.toLocaleString("en-US")} active listings.`;

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">
        {`Data from active listings published on the platform. ${sampleNote} Prices are hosts’ advertised monthly rent and exclude fees.`}
      </p>
      <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { icon: DollarSign, label: "Average monthly rent", value: formatPrice(stats.avgPrice), sub: "Across all cities" },
          { icon: Building2, label: "Active listings", value: `${stats.totalListings.toLocaleString("en-US")}${stats.approximate ? "+" : ""}`, sub: "Published and available" },
          { icon: MapPin, label: "Cities", value: stats.cities.toLocaleString("en-US"), sub: "With at least one listing" },
          { icon: Users, label: "Hosts", value: stats.totalLandlords.toLocaleString("en-US"), sub: "With active listings" },
        ].map((s, i) => (
          <Reveal as="li" key={s.label} index={i}>
            <StatCard {...s} />
          </Reveal>
        ))}
      </ul>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Reveal>
          <Card
            title="Average monthly rent by city"
            description={`The ${chartData.length} highest-priced cities by average advertised rent.`}
          >
            <div style={{ height: chartHeight(chartData.length) }}>
              <CityPriceChart data={chartData} />
            </div>
            <details className="group mt-4">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Show as a table
              </summary>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Average monthly rent by city</caption>
                  <thead className="text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-2 pr-3 font-medium">City</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Average rent</th>
                      <th scope="col" className="py-2 text-right font-medium">Listings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prices.map((p) => (
                      <tr key={`${p.city}-${p.state}`} className="border-t border-border">
                        <td className="py-2 pr-3 text-foreground">{p.city}, {p.state}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{formatPrice(p.avgPrice)}</td>
                        <td className="py-2 text-right tabular-nums">{p.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>
        </Reveal>
        <div className="space-y-6">
          <Reveal index={1}>
            <Card title="Property types">
              <BarList rows={types.slice(0, 6).map((t) => ({ label: t.type, count: t.count }))} total={stats.totalListings} />
            </Card>
          </Reveal>
          <Reveal index={2}>
            <Card title="Most common amenities">
              <BarList rows={amenities.slice(0, 6).map((a) => ({ label: a.amenity, count: a.count }))} total={stats.totalListings} />
            </Card>
          </Reveal>
        </div>
      </div>

      <section aria-labelledby="cities-title">
        <h2 id="cities-title" className="text-xl font-semibold tracking-tight text-foreground">
          Cities with the most listings
        </h2>
        <ul className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          {mostListed.map((c, i) => (
            <Reveal as="li" key={`${c.city}-${c.state}`} index={i}>
              <Link
                href={`/search?city=${encodeURIComponent(c.city)}&state=${encodeURIComponent(c.state)}`}
                className="lift press flex h-full flex-col rounded-xl border border-border bg-card p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="font-medium text-foreground">
                  {c.city}, {c.state}
                </span>
                <span className="mt-1 text-sm text-muted-foreground">
                  {c.count} {c.count === 1 ? "listing" : "listings"} · avg {formatPrice(c.avgPrice)}/mo
                </span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>
    </div>
  );
}
