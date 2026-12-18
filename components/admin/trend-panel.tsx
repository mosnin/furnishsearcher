"use client";

import { useId } from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { cardClass } from "./page-header";
import { dayLabel } from "./day-label";

const TrendChart = dynamic(() => import("./trend-chart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[180px] w-full rounded-lg" />,
});

export interface DailyRow {
  day: string;
  signups: number;
  listings: number;
}

function Panel({ title, total, children }: { title: string; total?: number; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        {total !== undefined ? (
          <p className="text-sm tabular-nums text-muted-foreground">
            <span className="font-semibold text-foreground">{total.toLocaleString("en-US")}</span> in 30 days
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/** 30-day signups and listings created, as two small-multiple bar charts plus a table view. */
export function TrendPanel({ series, capped, loading }: { series?: DailyRow[]; capped?: boolean; loading?: boolean }) {
  const rows = series ?? [];
  const signups = rows.map((r) => ({ day: r.day, value: r.signups }));
  const listings = rows.map((r) => ({ day: r.day, value: r.listings }));
  const titleId = useId();
  const sum = (a: { value: number }[]) => a.reduce((n, p) => n + p.value, 0);
  return (
    <section className={`${cardClass} min-w-0 p-4 sm:p-5`} aria-labelledby={titleId}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="text-base font-semibold text-foreground">
          Last 30 days
        </h2>
        <p className="text-xs text-muted-foreground">Daily counts, UTC days{capped ? " · partial: sample limit reached" : ""}</p>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
        <Panel title="New signups" total={loading ? undefined : sum(signups)}>
          {loading ? <Skeleton className="h-[180px] w-full rounded-lg" /> : <TrendChart data={signups} label="Signups" />}
        </Panel>
        <Panel title="Listings created" total={loading ? undefined : sum(listings)}>
          {loading ? <Skeleton className="h-[180px] w-full rounded-lg" /> : <TrendChart data={listings} label="Listings" />}
        </Panel>
      </div>
      {!loading && rows.length ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            View as table
          </summary>
          <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Day</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Signups</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Listings</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((r) => (
                  <tr key={r.day} className="border-t border-border">
                    <td className="px-3 py-1.5">{dayLabel(r.day)}</td>
                    <td className="px-3 py-1.5 text-right">{r.signups}</td>
                    <td className="px-3 py-1.5 text-right">{r.listings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </section>
  );
}
