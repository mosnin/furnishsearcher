"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "convex/react";
import { BarChart3, Bookmark, Eye, MessageSquare, Percent } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion";
import { money } from "@/components/bookings/format";
import { cn } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader, SectionCard, StatCard } from "./ui";
import { ListingStatusBadge, type ListingStatus } from "./listing-status";
import type { ViewsPoint } from "./views-chart";

const ViewsChart = dynamic(() => import("./views-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-lg" />,
});

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

type BookingCounts = Partial<Record<string, number>>;

export interface HostStats {
  days: number;
  totalListings: number;
  activeListings: number;
  views: number;
  inquiries: number;
  inquiriesInRange: number;
  saves: number;
  bookings: BookingCounts;
  viewsByDay: ViewsPoint[];
  approximate: boolean;
}

export interface PerfRow {
  _id: string;
  title: string;
  status: ListingStatus;
  price: number;
  views: number;
  inquiries: number;
  inquiriesInRange: number;
  saves: number;
  bookings: BookingCounts;
}

const BOOKED = ["confirmed", "active", "completed"];
const STATUS_ORDER: { id: string; label: string }[] = [
  { id: "requested", label: "Requested" },
  { id: "offered", label: "Offer sent" },
  { id: "accepted", label: "Pre-approved" },
  { id: "confirmed", label: "Confirmed" },
  { id: "active", label: "Staying now" },
  { id: "completed", label: "Completed" },
  { id: "declined", label: "Declined" },
  { id: "withdrawn", label: "Withdrawn" },
  { id: "cancelled", label: "Cancelled" },
  { id: "expired", label: "Expired" },
];

const sum = (b: BookingCounts, keys = BOOKED) => keys.reduce((s, k) => s + (b[k] ?? 0), 0);
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 1000) / 10}%` : "–");

export function RangeSelector({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <div role="radiogroup" aria-label="Date range" className="inline-flex rounded-xl border border-border bg-background p-1">
      {RANGES.map((r) => (
        <button
          key={r}
          role="radio"
          aria-checked={value === r}
          onClick={() => onChange(r)}
          className={cn(
            "press min-h-[36px] rounded-lg px-3 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {r} days
        </button>
      ))}
    </div>
  );
}

export function AnalyticsView({
  range,
  onRange,
  stats,
  perf,
}: {
  range: Range;
  onRange: (r: Range) => void;
  stats: HostStats | null | undefined;
  perf: PerfRow[] | undefined;
}) {
  const loading = stats === undefined;
  const booked = stats ? sum(stats.bookings) : 0;
  const totalRequests = stats ? Object.values(stats.bookings).reduce<number>((s, n) => s + (n ?? 0), 0) : 0;

  return (
    <PageContainer className="max-w-6xl">
      <PageHeader title="Analytics" description="How guests find and respond to your listings." actions={<RangeSelector value={range} onChange={onRange} />} />

      {stats === null || (stats && stats.totalListings === 0) ? (
        <EmptyState
          icon={BarChart3}
          title="No data yet"
          description="Analytics start once you have a listing that guests can find."
          action={
            <Button asChild className="press">
              <Link href="/dashboard/landlord/listings/new">Create a listing</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {loading ? (
              Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[92px] rounded-xl" />)
            ) : (
              <>
                <Reveal index={0}>
                  <StatCard label="Listing views" value={stats.views.toLocaleString()} hint={`Last ${stats.days} days`} icon={Eye} />
                </Reveal>
                <Reveal index={1}>
                  <StatCard label="New inquiries" value={stats.inquiriesInRange.toLocaleString()} hint={`Last ${stats.days} days · ${stats.inquiries} all time`} icon={MessageSquare} />
                </Reveal>
                <Reveal index={2}>
                  <StatCard label="Saves" value={stats.saves.toLocaleString()} hint="Guests who saved a listing" icon={Bookmark} />
                </Reveal>
                <Reveal index={3}>
                  <StatCard label="Inquiry to booking" value={pct(booked, stats.inquiries)} hint={`${booked} booked of ${stats.inquiries} inquiries, all time`} icon={Percent} />
                </Reveal>
              </>
            )}
          </div>

          <SectionCard title="Views per day" description={stats ? `Last ${stats.days} days, all listings` : undefined}>
            <div className="h-64">{loading ? <Skeleton className="h-full w-full rounded-lg" /> : <ViewsChart data={stats.viewsByDay} />}</div>
            {stats && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Show as table</summary>
                <table className="mt-2 w-full max-w-xs text-left">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="py-1 font-medium">Day (UTC)</th>
                      <th className="py-1 text-right font-medium">Views</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.viewsByDay.map((p) => (
                      <tr key={p.day} className="border-t border-border">
                        <td className="py-1">{p.day}</td>
                        <td className="py-1 text-right tabular-nums">{p.views}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            )}
          </SectionCard>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
            <SectionCard title="Reservations by status" description="All time">
              {loading ? (
                <Skeleton className="h-40" />
              ) : totalRequests === 0 ? (
                <p className="text-sm text-muted-foreground">No reservation requests yet.</p>
              ) : (
                <ul className="space-y-2">
                  {STATUS_ORDER.filter((s) => (stats.bookings[s.id] ?? 0) > 0).map((s) => {
                    const n = stats.bookings[s.id] ?? 0;
                    return (
                      <li key={s.id}>
                        <div className="flex justify-between text-sm">
                          <span className="text-foreground">{s.label}</span>
                          <span className="tabular-nums text-muted-foreground">{n}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div className="h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${n / totalRequests})` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>

            <SectionCard
              title="By listing"
              description={stats ? `Views and inquiries: last ${stats.days} days. Saves and bookings: all time.` : undefined}
              bodyClassName="p-0"
            >
              {perf === undefined ? (
                <div className="space-y-2 p-4">
                  <Skeleton className="h-10" />
                  <Skeleton className="h-10" />
                  <Skeleton className="h-10" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-2 font-medium sm:px-5">Listing</th>
                        <th className="px-2 py-2 text-right font-medium">Views</th>
                        <th className="px-2 py-2 text-right font-medium">Inquiries</th>
                        <th className="px-2 py-2 text-right font-medium">Saves</th>
                        <th className="px-4 py-2 text-right font-medium sm:px-5">Booked</th>
                      </tr>
                    </thead>
                    <tbody>
                      {perf.map((p) => (
                        <tr key={p._id} className="border-b border-border last:border-0">
                          <td className="max-w-[260px] px-4 py-3 sm:px-5">
                            <Link href={`/dashboard/landlord/listings/${p._id}/edit`} className="block truncate font-medium text-foreground hover:underline">
                              {p.title}
                            </Link>
                            <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                              <ListingStatusBadge status={p.status} /> {money(p.price)}/mo
                            </span>
                          </td>
                          <td className="px-2 py-3 text-right tabular-nums">{p.views}</td>
                          <td className="px-2 py-3 text-right tabular-nums">{p.inquiriesInRange}</td>
                          <td className="px-2 py-3 text-right tabular-nums">{p.saves}</td>
                          <td className="px-4 py-3 text-right tabular-nums sm:px-5">{sum(p.bookings)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          </div>
          {stats?.approximate && (
            <p className="text-xs text-muted-foreground">Some totals are capped for very large accounts and may be slightly low.</p>
          )}
        </>
      )}
    </PageContainer>
  );
}

export function HostAnalytics() {
  const [range, setRange] = useState<Range>(30);
  const stats = useQuery(api.analytics.getListingStats, { days: range });
  const perf = useQuery(api.analytics.getListingPerformance, { days: range });
  return <AnalyticsView range={range} onRange={setRange} stats={stats as HostStats | null | undefined} perf={perf as PerfRow[] | undefined} />;
}
