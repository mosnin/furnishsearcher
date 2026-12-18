"use client";
import { useEffect, useState } from "react";
import {
  ActionLink,
  Button,
  PageHeader,
  SelectField,
} from "@/components/ui-system/primitives";
import styles from "./page.module.css";
import { ResponseRatePanel } from "@/components/response-rate-panel";
import { MapEligibilityPanel } from "@/components/map-eligibility-panel";
import Link from "next/link";
import { usePaginatedQuery, useQuery, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatPrice } from "@/lib/utils";
import {
  PERFORMANCE_METRICS,
  metricLabels,
  emptyPerformance,
  performanceReportSeries,
  reportRefreshDelay,
  performanceCsv,
  metricRecorded,
  type PerformanceMetric,
} from "@/lib/listing-performance";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
export default function LandlordAnalyticsPage() {
  const { authUserId: userId, isLoaded } = useAuthState();
  return !isLoaded ? (
    <p role="status" className="ds-caption">
      Loading account…
    </p>
  ) : userId ? (
    <AccountPerformance key={userId} />
  ) : (
    <p className="ds-caption">
      Please sign in to view your listing performance.
    </p>
  );
}
function AccountPerformance() {
  const { isAuthenticated } = useConvexAuth();
  const { authUserId: userId } = useAuthState();
  const me = useCurrentAccount();
  const { results, status, loadMore } = usePaginatedQuery(
    api.listingPerformance.properties,
    isAuthenticated && me ? {} : "skip",
    { initialNumItems: 30 },
  );
  const [selected, setSelected] = useState<Id<"listings"> | null>(null),
    [days, setDays] = useState(90),
    [refreshKey, setRefreshKey] = useState(() => crypto.randomUUID()),
    [metric, setMetric] = useState<PerformanceMetric>("views");
  const listingId = selected;
  const report = useQuery(
    api.listingPerformance.report,
    isAuthenticated && me
      ? { ...(listingId ? { listingId } : {}), days, refreshKey }
      : "skip",
  );
  useEffect(() => {
    const refresh = () => setRefreshKey(crypto.randomUUID());
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    // The native sample supplies both the deadline and current time. This
    // duration remains valid even if the device clock is ahead or behind.
    const timer = report
      ? setTimeout(refresh, reportRefreshDelay(report))
      : undefined;
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [report?.generatedAt, report?.end]);
  const rows = report ? performanceReportSeries(report) : [];
  const totals = rows.reduce((counts, row) => {
    for (const key of PERFORMANCE_METRICS)
      if (metricRecorded(row, key)) counts[key] += row[key];
    return counts;
  }, emptyPerformance());
  function download() {
    if (!report) return;
    const url = URL.createObjectURL(
      new Blob([performanceCsv(rows, report.mode)], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `listing-performance-${report.mode}-${report.listingId ?? "all"}-${days}-days.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (me === undefined)
    return (
      <p role="status" className="ds-caption">
        Loading account…
      </p>
    );
  if (!me)
    return <p className="ds-caption">Complete your account profile first.</p>;
  return (
    <div className={`ds-page ${styles.page}`}>
      <PageHeader
        title="Listing performance"
        description="Recorded daily activity for each rental space. Dates use UTC. Browser observations are not verified unique people."
      />
      <div className={styles.filters}>
        <SelectField
          label="Property or unit"
          value={listingId ?? ""}
          onValueChange={(value) =>
            setSelected(value ? (value as Id<"listings">) : null)
          }
          options={[
            { value: "", label: "All my rental spaces" },
            ...results.map((row) => ({
              value: row.id,
              label: row.title + (row.unitName ? ` · ${row.unitName}` : ""),
            })),
          ]}
        />
        {status === "CanLoadMore" && (
          <Button variant="secondary" onClick={() => loadMore(30)}>
            Load more rental spaces
          </Button>
        )}
        <SelectField
          label="Reporting period"
          value={String(days)}
          onValueChange={(value) => setDays(Number(value))}
          options={[7, 30, 90].map((n) => ({
            value: String(n),
            label: `Last ${n} days`,
          }))}
        />
      </div>
      {report && (
        <p className={styles.note}>
          Reporting dates: {new Date(report.start).toISOString().slice(0, 10)}{" "}
          through {new Date(report.end - 86400000).toISOString().slice(0, 10)}{" "}
          UTC. Checked{" "}
          {new Date(report.generatedAt)
            .toISOString()
            .replace("T", " ")
            .slice(0, 19)}{" "}
          UTC.
        </p>
      )}
      <div className={styles.legacyPanel}>
        <ResponseRatePanel
          key={listingId ?? "all"}
          listingId={listingId}
          refreshKey={refreshKey}
        />
      </div>
      {status === "LoadingFirstPage" || status === "LoadingMore" ? (
        <p role="status" className={styles.note}>
          Loading rental spaces…
        </p>
      ) : results.length === 0 ? (
        <p className={styles.note}>
          No rental spaces are associated with this account.{" "}
          <Link
            className={styles.inlineLink}
            href="/dashboard/landlord/listings"
          >
            Manage listings
          </Link>
        </p>
      ) : null}
      {me && report === undefined ? (
        <p role="status" className={styles.note}>
          Loading private activity…
        </p>
      ) : (
        report && (
          <>
            <div className={styles.reportHeader}>
              <h2>
                {report.title}
                {report.price !== null
                  ? ` · ${formatPrice(report.price)}/month`
                  : ""}
              </h2>
              <Button variant="secondary" onClick={download}>
                Download daily CSV
              </Button>
            </div>
            <p className={styles.note}>
              {report.startedAt === null
                ? "No dated activity has been recorded for this owner and rental space. Earlier daily history is unavailable."
                : `First recorded activity: ${new Date(report.startedAt).toISOString().replace("T", " ").slice(0, 19)} UTC. The first collection day may be partial; earlier days are unavailable.`}{" "}
              {report.mode === "test"
                ? "Test-environment activity; production figures are separate."
                : "Production-environment activity."}
            </p>
            <p className={styles.note}>
              {report.phoneStartedAt === null
                ? "Phone reveal history is unavailable until the first counted reveal."
                : `Phone reveal collection began ${new Date(report.phoneStartedAt).toISOString().replace("T", " ").slice(0, 19)} UTC. Earlier phone history is unavailable and its first day may be partial.`}{" "}
              Successful number reveals count at most once per signed-in
              account/rental space/UTC day. Staff and the owner are excluded.
              This records access to the number, not a completed call or text.
            </p>
            <p className={styles.note}>
              {report.unmatchedStartedAt === null
                ? "Unmatched lead history is unavailable until the first counted partial match."
                : `Unmatched lead collection began ${new Date(report.unmatchedStartedAt).toISOString().replace("T", " ").slice(0, 19)} UTC. Earlier unmatched history is unavailable and its first day may be partial.`}{" "}
              Lead counts are request/rental-space pairs; one request can count
              for multiple spaces and later as matched. They record first
              qualifying matches, rather than the number of currently open
              leads.
            </p>
            <div className={styles.metrics}>
              {PERFORMANCE_METRICS.map((key) => (
                <div className={styles.metric} key={key}>
                  <div>
                    <p>{metricLabels[key]}</p>
                    <strong>
                      {(key === "phoneReveals"
                        ? report.phoneStartedAt
                        : key === "unmatchedLeads"
                          ? report.unmatchedStartedAt
                          : report.startedAt) === null
                        ? "Unavailable"
                        : totals[key].toLocaleString()}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
            <MapEligibilityPanel
              key={`${listingId ?? "all"}-${days}`}
              listingId={listingId}
              days={days}
              refreshKey={refreshKey}
            />
            <section
              className={`ds-panel ${styles.chartPanel}`}
              aria-label="Daily listing activity"
            >
              <SelectField
                label="Chart activity"
                value={metric}
                onValueChange={(value) => setMetric(value as PerformanceMetric)}
                options={PERFORMANCE_METRICS.map((key) => ({
                  value: key,
                  label: metricLabels[key],
                }))}
              />
              {(metric === "phoneReveals"
                ? report.phoneStartedAt
                : metric === "unmatchedLeads"
                  ? report.unmatchedStartedAt
                  : report.startedAt) === null ? (
                <p className={styles.note}>No dated activity to chart yet.</p>
              ) : (
                <div className={styles.chart}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={rows.map((row) => ({
                        ...row,
                        date: new Date(row.day).toISOString().slice(0, 10),
                        value: metricRecorded(row, metric) ? row[metric] : null,
                      }))}
                    >
                      <CartesianGrid vertical={false} stroke="#ececec" />
                      <XAxis
                        dataKey="date"
                        minTickGap={40}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 10, fill: "#616161" }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tickLine={false}
                        axisLine={false}
                        width={28}
                        tick={{ fontSize: 10, fill: "#616161" }}
                      />
                      <Tooltip cursor={{ fill: "#f4f4f4" }} />
                      <Bar
                        dataKey="value"
                        name={metricLabels[metric]}
                        fill="#303030"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <details>
                <summary>Daily data table</summary>
                <div className="ds-table-wrap">
                  <table className={`ds-table ${styles.table}`}>
                    <caption>
                      Unavailable days have no reconstructed daily values. A
                      recorded zero means no accepted events, not confirmed
                      absence of traffic.
                    </caption>
                    <thead>
                      <tr>
                        <th>Date (UTC)</th>
                        {PERFORMANCE_METRICS.map((key) => (
                          <th key={key}>{metricLabels[key]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.day}>
                          <th scope="row">
                            {new Date(row.day).toISOString().slice(0, 10)}
                          </th>
                          {PERFORMANCE_METRICS.map((key) => (
                            <td key={key}>
                              {metricRecorded(row, key)
                                ? row[key].toLocaleString()
                                : "Unavailable"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </section>
            <div className={styles.footnotes}>
              <p>
                Search appearances count visible cards or individual map pins,
                with a one-second visibility delay. Grouped map spaces count
                only when individually shown. Views count a visible property
                page after one second. Appearances, views and completed
                share/copy actions are capped at one per listing/account or page
                reference per UTC day. Browser observations respect Do Not Track
                and Global Privacy Control and exclude the signed-in owner and
                staff; anonymous references can reset and are not proof of
                unique visitors.
              </p>
              <p>
                Saves added/removed, accepted booking requests, new
                traveler-created threads and first stored housing-request
                matches come from their native transactions. Saves are actions
                during this period, not current favorites. Shares measure the
                completed browser action, not delivery to another person.
                Requests and threads can overlap; they are separate activity
                counts.
              </p>
              <p>
                Legacy stored view counter:{" "}
                {report.legacyViews === null
                  ? "select a rental space"
                  : report.legacyViews.toLocaleString()}
                . It predates the current checks and has no recoverable daily
                history. It is excluded from this chart. Current unmatched
                criteria are available on the Tenant Requests page. Recorded map
                eligibility checks are shown separately above; missing checks
                cannot establish continuous eligibility. Current reviews remain
                available on the listing.{" "}
                {report.status
                  ? `Status “${report.status}” does not by itself prove current publication eligibility.`
                  : "Portfolio totals count activity attributed to this account when it owned the rental spaces. Per-space reports use the current owner."}
              </p>
            </div>
            {report.listingId && (
              <div>
                <ActionLink
                  href={`/dashboard/landlord/listings/${report.listingId}/edit`}
                >
                  Manage this rental space
                </ActionLink>
              </div>
            )}
          </>
        )
      )}
      <Link className={styles.inlineLink} href="/market-insights">
        Explore market supply and recorded demand
      </Link>
    </div>
  );
}
