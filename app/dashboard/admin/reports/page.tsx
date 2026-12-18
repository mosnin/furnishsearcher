"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  PageHeader,
  Widget,
  Metric,
  Empty,
} from "@/components/ui-system/primitives";
import { ListingStatus } from "@/components/dashboard/home-widgets";
import { formatDollars, roleLabels } from "@/components/admin/admin-ui";

const capped = (count: number, cap: boolean) =>
  `${count.toLocaleString("en-US")}${cap ? "+" : ""}`;
const day = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function AdminReportsPage() {
  const overview = useQuery(api.admin.overview, {});
  const supply = useQuery(api.analytics.getPlatformStats, {});
  const types = useQuery(api.analytics.getPropertyTypeDistribution, {});

  const series =
    overview?.series.map((point) => ({
      date: day.format(point.day),
      signups: point.signups,
      listings: point.listings,
    })) ?? [];
  const signups = series.reduce((sum, p) => sum + p.signups, 0);
  const created = series.reduce((sum, p) => sum + p.listings, 0);
  const typeTotal = types?.reduce((sum, t) => sum + t.count, 0) ?? 0;

  return (
    <div className="ds-page">
      <PageHeader
        title="Platform analytics"
        description="Growth over the last 30 days and the published supply travelers can search."
      />
      <div className="ds-metrics">
        <Metric
          label="Published listings"
          value={supply ? supply.totalListings.toLocaleString("en-US") : "—"}
          detail="Visible to travelers in search"
          loading={!supply}
        />
        <Metric
          label="Hosting owners"
          value={supply ? supply.totalLandlords.toLocaleString("en-US") : "—"}
          detail="Owners with a published listing"
          loading={!supply}
        />
        <Metric
          label="Average rent"
          value={supply ? `${formatDollars(supply.avgPrice)}/mo` : "—"}
          detail="Across published listings"
          loading={!supply}
        />
        <Metric
          label="Cities"
          value={supply ? supply.cities.toLocaleString("en-US") : "—"}
          detail="With at least one published listing"
          loading={!supply}
        />
      </div>
      <div className="ds-home-grid">
        <Widget
          title="Sign-ups and new listings"
          description="Last 30 days, by UTC day"
          className="ds-full"
        >
          {!overview ? (
            <Empty title="Loading growth…" />
          ) : (
            <>
              <div
                className="ds-chart"
                role="img"
                aria-label={`Last 30 days: ${signups} new accounts and ${created} new listings.`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={series}
                    margin={{ top: 15, left: -20, right: 10, bottom: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke="#ececec" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: "#616161" }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={45}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: "#616161" }}
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        border: "1px solid #ddd",
                        fontSize: 12,
                      }}
                    />
                    <Area
                      name="New accounts"
                      dataKey="signups"
                      type="linear"
                      stroke="#303030"
                      fill="#e8e8e8"
                      strokeWidth={1.5}
                      isAnimationActive={false}
                    />
                    <Area
                      name="New listings"
                      dataKey="listings"
                      type="linear"
                      stroke="#989898"
                      fill="transparent"
                      strokeWidth={1.5}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="ds-chart-legend">
                <span>
                  <i />
                  New accounts · {signups.toLocaleString("en-US")}
                  {overview.seriesCapped ? "+" : ""}
                </span>
                <span>
                  <i />
                  New listings · {created.toLocaleString("en-US")}
                  {overview.seriesCapped ? "+" : ""}
                </span>
              </div>
            </>
          )}
          <footer className="ds-widget-footer">
            {overview?.seriesCapped
              ? "Some days passed the read limit, so the chart shows a lower bound."
              : "Accounts and listings created in each UTC day."}
          </footer>
        </Widget>
        <Widget title="Accounts by type">
          {!overview ? (
            <Empty title="Loading accounts…" />
          ) : (
            <Breakdown
              rows={(["tenant", "landlord", "admin"] as const).map((role) => ({
                key: role,
                label: roleLabels[role],
                value: capped(
                  overview.users[role].count,
                  overview.users[role].capped,
                ),
              }))}
            />
          )}
          {overview?.capped && (
            <footer className="ds-widget-footer">
              Counts stop at {overview.countCap.toLocaleString("en-US")} and
              show a plus sign past that.
            </footer>
          )}
        </Widget>
        <Widget title="Listings by status">
          {!overview ? (
            <Empty title="Loading listings…" />
          ) : (
            <Breakdown
              rows={(
                ["active", "pending", "inactive", "rejected"] as const
              ).map((status) => ({
                key: status,
                label: <ListingStatus status={status} />,
                value: capped(
                  overview.listings[status].count,
                  overview.listings[status].capped,
                ),
              }))}
            />
          )}
        </Widget>
        <Widget title="Published supply by property type" className="ds-full">
          {!types ? (
            <Empty title="Loading property types…" />
          ) : !types.length ? (
            <Empty title="No published listings yet">
              Property types appear once listings are published.
            </Empty>
          ) : (
            <Breakdown
              rows={types.map((t) => ({
                key: t.type,
                label: t.type.charAt(0).toUpperCase() + t.type.slice(1),
                value: `${t.count.toLocaleString("en-US")} · ${Math.round((t.count / Math.max(typeTotal, 1)) * 100)}%`,
              }))}
            />
          )}
        </Widget>
      </div>
    </div>
  );
}

function Breakdown({
  rows,
}: {
  rows: { key: string; label: React.ReactNode; value: string }[];
}) {
  return (
    <div className="ds-table-wrap">
      <table className="ds-table ds-admin-compact">
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td>{row.label}</td>
              <td className="ds-numeric">{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
