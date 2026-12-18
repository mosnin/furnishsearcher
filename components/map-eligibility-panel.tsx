"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui-system/primitives";
import { eligibilityReportSeries, eligibilityCsv } from "@/lib/map-eligibility";
import { errorMessage } from "@/lib/errors";
import styles from "./map-eligibility-panel.module.css";
export function MapEligibilityPanel({
  listingId,
  days,
  refreshKey,
}: {
  listingId: Id<"listings"> | null;
  days: number;
  refreshKey?: string;
}) {
  const report = useQuery(api.mapEligibility.report, {
    ...(listingId ? { listingId } : {}),
    days,
    refreshKey,
  });
  const check = useMutation(api.mapEligibility.check),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const rows = report ? eligibilityReportSeries(report) : [],
    observed = rows.filter((r) => r.observation),
    total = observed.reduce((n, r) => n + r.observation!.eligibleSpaces, 0);
  async function refresh() {
    if (!listingId) return;
    setBusy(true);
    setError("");
    try {
      await check({ listingId });
    } catch (e) {
      setError(errorMessage(e, "Could not check eligibility."));
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!report) return;
    const url = URL.createObjectURL(
        new Blob([eligibilityCsv(rows, report.mode, !listingId)], {
          type: "text/csv;charset=utf-8",
        }),
      ),
      link = document.createElement("a");
    link.href = url;
    link.download = `map-eligibility-${report.mode}-${listingId ?? "all"}-${days}-days.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section
      aria-label="Recorded map eligibility"
      className={`ds-panel ${styles.panel}`}
    >
      <div className={styles.header}>
        <h2>Recorded map eligibility</h2>
        <div className={styles.actions}>
          {listingId && (
            <Button
              type="button"
              variant="secondary"
              disabled={!report || busy}
              onClick={refresh}
            >
              {busy ? "Checking…" : "Check this space now"}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={!report}
            onClick={download}
          >
            Download eligibility CSV
          </Button>
        </div>
      </div>
      {!report ? (
        <p role="status" className={styles.note}>
          Loading eligibility history…
        </p>
      ) : (
        <>
          <div className={styles.figures}>
            <div>
              <p className={styles.note}>
                {listingId
                  ? "Days eligible for the map"
                  : "Eligible rental-space days"}
              </p>
              <strong>
                {observed.length ? total.toLocaleString() : "Unavailable"}
              </strong>
            </div>
            <div>
              <p>Days with checks</p>
              <strong>
                {observed.length} / {days}
              </strong>
            </div>
            {listingId && (
              <div>
                <p>Current eligibility</p>
                <strong>
                  {report.currentEligible
                    ? "Eligible for the map"
                    : "Not currently eligible"}
                </strong>
              </div>
            )}
          </div>
          <p className={styles.note}>
            {report.totals
              ? `Since ${new Date(report.totals.firstCheckedAt).toISOString().slice(0, 10)} UTC: ${report.totals.eligibleSpaceDays.toLocaleString()} recorded eligible ${listingId ? "days" : "rental-space days"}. These totals remain when older daily rows leave the 90-day report.`
              : "Since-collection totals are unavailable until the first recorded check."}
          </p>
          <p className={styles.note}>
            A day counts when a recorded check confirms that this rental can
            appear on the unfiltered search map: current publication, approval,
            identity, paid access and map location must qualify. It counts once
            per rental space per UTC day, even if the space is later hidden.
            This is eligibility, not an impression or a promise that a pin was
            displayed.
          </p>
          {!listingId && (
            <p className={styles.note}>
              Portfolio totals add each observed rental-space day. Two eligible
              spaces on the same date count as two. Observed-space counts may
              change as a daily scan completes.
            </p>
          )}
          <p className={styles.note}>
            Daily scans and supported listing changes record checks. A negative
            check means the space was not observed eligible at that time; it
            does not prove absence for the entire day. Missing days and earlier
            history stay unavailable. Brief eligibility between checks may be
            unrecorded.{" "}
            {process.env.NODE_ENV !== "production" && report.mode === "test"
              ? "Development data; production history is separate."
              : ""}
          </p>
          <details>
            <summary>Daily eligibility checks</summary>
            <div className="ds-table-wrap">
              <table className={`ds-table ${styles.table}`}>
                <caption>
                  No checks means unavailable, rather than an invented zero.
                  Check times use UTC.
                </caption>
                <thead>
                  <tr>
                    <th>Date (UTC)</th>
                    <th>Eligible spaces observed</th>
                    <th>Spaces checked</th>
                    <th>Last check</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ day, observation: o }) => (
                    <tr key={day}>
                      <td>{new Date(day).toISOString().slice(0, 10)}</td>
                      <td>
                        {!o
                          ? "Unavailable"
                          : o.eligibleSpaces
                            ? o.eligibleSpaces.toLocaleString()
                            : "Not observed eligible"}
                      </td>
                      <td>
                        {o?.observedSpaces.toLocaleString() ?? "Unavailable"}
                      </td>
                      <td>
                        {o
                          ? new Date(o.lastCheckedAt)
                              .toISOString()
                              .slice(11, 19)
                          : "Unavailable"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </section>
  );
}
