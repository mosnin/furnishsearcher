"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ContentSection } from "@/components/public-page";
import { formatPrice } from "@/lib/utils";
import { marketScope, MIN_MARKET_CONTRIBUTORS, type Bucket } from "@/lib/market-insights";
import { REGIONS } from "@/lib/locations";
import { buildSearchUrl } from "@/lib/search";
import { errorMessage } from "@/lib/errors";
import { amenityLabel, propertyTypeLabel } from "@/lib/search-options";

const LABELS: Record<string, string> = {
  search: "Recorded searches",
  inquiry: "Stay inquiries",
  conversation: "New traveler conversations",
  housing_request: "Housing requests",
};

/** A metric tile. `value: null` means the count is held back for privacy; it reads like the breakdown empty state. */
function Stat({ label, value, note }: { label: string; value: string | null; note: string }) {
  return (
    <div className="ds-panel w-market-stat">
      <p>{label}</p>
      {value === null ? (
        <p className="w-market-empty">Not enough recorded activity to show this count.</p>
      ) : (
        <strong>{value}</strong>
      )}
      <span>{note}</span>
    </div>
  );
}

function Breakdown({
  title,
  buckets,
  dimension,
  empty,
}: {
  title: string;
  buckets: Bucket[];
  dimension: string;
  empty: string;
}) {
  const rows = buckets.filter((x) => x.dimension === dimension).sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...rows.map((x) => x.count));
  return (
    <div className="ds-panel w-market-breakdown">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p className="w-market-empty">{empty}</p>
      ) : (
        <table>
          <thead className="sr-only">
            <tr>
              <th>Category</th>
              <th>Count</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">
                  {dimension === "amenity"
                    ? amenityLabel(row.key)
                    : dimension === "type"
                      ? propertyTypeLabel(row.key)
                      : row.key}
                  <span aria-hidden="true" className="w-market-bar">
                    <span style={{ width: `${(row.count / max) * 100}%` }} />
                  </span>
                </th>
                <td>{row.count.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function MarketInsightsView() {
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [selected, setSelected] = useState<{ city?: string; state?: string }>({});
  const [error, setError] = useState("");
  const data = useQuery(api.marketInsights.overview, selected);
  const cities = useQuery(api.analytics.getPricesByCity, {});
  const supply = data?.supply;
  const searches = data?.demand.find((x) => x.kind === "search");
  const title = selected.city ? `${selected.city}, ${selected.state}` : "All markets";

  function choose(nextCity: string, nextState: string) {
    try {
      marketScope(nextCity || undefined, nextState || undefined);
      setSelected(nextCity ? { city: nextCity.trim(), state: nextState } : {});
      setCity(nextCity);
      setState(nextState);
      setError("");
    } catch (err) {
      setError(errorMessage(err, "Choose a city and country or US state."));
    }
  }

  return (
    <>
      <form
        className="w-form w-form-panel w-market-form"
        onSubmit={(event) => {
          event.preventDefault();
          choose(city, state);
        }}
      >
        <label className="ds-field">
          <span>City</span>
          <input
            className="ds-input"
            value={city}
            maxLength={100}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Austin"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "market-error" : undefined}
          />
        </label>
        <label className="ds-field">
          <span>Country or US state</span>
          <select className="ds-input" value={state} onChange={(event) => setState(event.target.value)}>
            <option value="">Select country or US state</option>
            {Object.entries(REGIONS).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <div className="w-market-form-actions">
          <button type="submit" className="w-black-button">
            View market
          </button>
          <button type="button" className="w-outline-button" onClick={() => choose("", "")}>
            All markets
          </button>
        </div>
        {error && (
          <p id="market-error" role="alert" className="w-form-error">
            {error}
          </p>
        )}
      </form>

      <section aria-labelledby="market-heading" className="public-content-section w-market-section">
        <div className="w-market-heading">
          <h2 id="market-heading">{title}</h2>
          <Link className="w-outline-button" href={buildSearchUrl(selected)}>
            Search these rentals
          </Link>
        </div>
        {data === undefined ? (
          <div className="w-market-stats" role="status" aria-label="Loading market data">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="ds-panel w-market-stat w-market-stat--loading t-skeleton" />
            ))}
          </div>
        ) : (
          <>
            {data.mode === "test" && (
              <p className="w-market-notice">
                Test environment. Records may be synthetic and are not production marketplace statistics.
              </p>
            )}
            <div className="w-market-stats">
              <Stat
                label="Eligible rental spaces"
                value={supply ? supply.listings.toLocaleString() : "Updating"}
                note="Separate rentable units count separately."
              />
              <Stat
                label="Average listed monthly rent"
                value={
                  supply?.avgCents !== null && supply?.avgCents !== undefined
                    ? formatPrice(supply.avgCents / 100)
                    : "—"
                }
                note="Listed rent before additional fees, not achieved rent."
              />
              {data.demand.slice(0, 2).map((row) => (
                <Stat
                  key={row.kind}
                  label={LABELS[row.kind]}
                  value={row.visible ? row.count!.toLocaleString() : null}
                  note="Last 30 days, including today."
                />
              ))}
            </div>
            <p className="public-content-note">
              {supply
                ? `Inventory was collected between ${new Date(supply.startedAt).toLocaleString()} and ${new Date(supply.completedAt).toLocaleString()}. Eligibility was checked as records were collected; availability still depends on your dates.`
                : "The first eligible inventory snapshot is still being collected. No inventory total is shown yet."}
            </p>
          </>
        )}
      </section>

      <ContentSection
        title="What people search for"
        description="Search filters recorded on Getaway, not verified travelers or total market demand."
      >
        <div className="w-market-grid w-market-grid--two">
          {["conversation", "housing_request"].map((kind) => {
            const row = data?.demand.find((x) => x.kind === kind);
            return (
              <Stat
                key={kind}
                label={LABELS[kind]}
                value={row?.visible ? row.count!.toLocaleString() : null}
                note="Recorded since collection began. Conversations and requests are counted separately."
              />
            );
          })}
        </div>
        <div className="w-market-grid w-market-grid--two">
          {[
            ["Monthly budget ceilings", "budget"],
            ["Requested bedrooms", "bedrooms"],
            ["Requested property types", "type"],
            ["Requested amenities", "amenity"],
            ["Move-in lead time", "lead"],
            ["Requested stay length", "duration"],
          ].map(([heading, dimension]) => (
            <Breakdown
              key={dimension}
              title={heading}
              dimension={dimension}
              buckets={searches?.buckets ?? []}
              empty="Not enough recorded search activity to show this breakdown."
            />
          ))}
        </div>
      </ContentSection>

      <ContentSection
        title="What is listed"
        description="Supply is separate from requested preferences. Only published homes with a valid city and region are included."
      >
        <div className="w-market-grid">
          <Breakdown
            title="Listed property types"
            dimension="type"
            buckets={supply?.buckets ?? []}
            empty="No eligible inventory in the completed snapshot."
          />
          <Breakdown
            title="Listed bedrooms"
            dimension="bedrooms"
            buckets={supply?.buckets ?? []}
            empty="No eligible inventory in the completed snapshot."
          />
          <Breakdown
            title="Listed amenities"
            dimension="amenity"
            buckets={supply?.buckets ?? []}
            empty="No standard amenities recorded in the snapshot."
          />
        </div>
      </ContentSection>

      <ContentSection
        title="Listed rent by city"
        description="Up to 20 cities ranked by highest average listed rent in the completed inventory snapshot. This describes supply, not popularity or demand."
      >
        {cities === undefined ? (
          <p role="status" className="w-market-empty">
            Loading cities…
          </p>
        ) : cities.length === 0 ? (
          <p className="w-market-empty">No eligible city inventory is recorded yet.</p>
        ) : (
          <div className="w-legal-table w-market-table" role="region" aria-label="Listed rent by city" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">City</th>
                  <th scope="col">Rental spaces</th>
                  <th scope="col">Average monthly rent</th>
                </tr>
              </thead>
              <tbody>
                {cities.map((row) => (
                  <tr key={`${row.city}-${row.state}`}>
                    <th scope="row">
                      <button type="button" className="w-market-city" onClick={() => choose(row.city, row.state)}>
                        {row.city}, {row.state}
                      </button>
                    </th>
                    <td>{row.count.toLocaleString()}</td>
                    <td>{formatPrice(row.avgPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ContentSection>

      <ContentSection title="About these numbers">
        <ul className="public-terms-list">
          <li>
            Search activity is reported by the browser. Repeat use and automated traffic may be included. Paging,
            sorting and live updates do not record the same filters again in one session per day. Do Not Track and
            Global Privacy Control are respected.
          </li>
          <li>
            {data?.collectedSince
              ? `Collection began ${new Date(data.collectedSince).toLocaleDateString()}; earlier activity is not backfilled. This report covers ${new Date(data.from).toLocaleDateString()} through ${new Date(data.through).toLocaleString()}.`
              : "No search history is shown before collection begins."}
          </li>
          <li>
            Each activity category stays hidden until at least {MIN_MARKET_CONTRIBUTORS} distinct accounts or browser
            sessions contribute in the report window. That is not a count of unique people.
          </li>
          <li>
            A search can include several property types or amenities, so their counts can exceed the number of
            searches. Traveler professions are not inferred from searches.
          </li>
          <li>Inquiries and housing requests are recorded by the server. A request is not a completed stay.</li>
        </ul>
      </ContentSection>
    </>
  );
}
