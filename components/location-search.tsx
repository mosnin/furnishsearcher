"use client";
import { useState, useEffect } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { SearchFilters } from "@/lib/search";
import type { PlaceCandidate } from "@/lib/geo";
import { Switch } from "@base-ui/react/switch";
import { CaretDown } from "@phosphor-icons/react";
import { errorMessage } from "@/lib/errors";
export function LocationSearch({
  filters,
  onChange,
}: {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}) {
  const capabilities = useQuery(api.geo.capabilities, {});
  const search = useAction(api.geo.searchPlaces),
    [text, setText] = useState(""),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [radius, setRadius] = useState(String(filters.radiusMiles ?? 10)),
    [places, setPlaces] = useState<PlaceCandidate[]>([]),
    [message, setMessage] = useState("");
  useEffect(
    () => setRadius(String(filters.radiusMiles ?? 10)),
    [filters.radiusMiles],
  );
  async function find() {
    setBusy(true);
    setMessage("");
    setPlaces([]);
    try {
      const result = await search({
        text,
        consent,
        expectedProvider: capabilities?.provider,
      });
      setPlaces(result.candidates);
      if (!result.candidates.length)
        setMessage(
          result.provider === "census"
            ? "No address match. Enter a full US street address, or use city/state above."
            : "No location matched. Include a city or a full address.",
        );
    } catch (e) {
      setMessage(errorMessage(e, "Location lookup failed."));
    } finally {
      setBusy(false);
    }
  }
  const active = filters.nearLatitude !== undefined;
  return (
    <details className="w-near-search" open={active || undefined}>
      <summary>
        <span>
          {active
            ? `Within ${filters.radiusMiles} miles of ${filters.nearLabel ?? "your reference location"}`
            : capabilities?.placeNames
              ? "Search near a workplace, address or ZIP"
              : "Search near a workplace or street address"}
        </span>
        <CaretDown size={16} aria-hidden="true" />
      </summary>
      <div className="w-near-body">
        <p>
          {capabilities?.placeNames
            ? "Search by a US address, workplace, neighborhood or ZIP."
            : "Enter a full US street address. Place-name and neighborhood lookup is not available here yet."}{" "}
          Distances use approximate property areas and are straight-line
          estimates, not commute times.
        </p>
        <div className="w-near-row">
          <label className="w-field">
            Reference location
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={200}
              placeholder="Hospital, workplace or street address"
            />
          </label>
          <label className="w-field">
            Distance
            <select value={radius} onChange={(e) => setRadius(e.target.value)}>
              {[0.5, 1, 2, 5, 10, 15, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "mile" : "miles"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="w-switch-row">
          <span>
            Send this search to{" "}
            {capabilities?.provider === "geoapify"
              ? "Geoapify"
              : "the US Census Bureau’s geocoder"}
            <small>Do not include confidential information.</small>
          </span>
          <Switch.Root
            className="w-switch"
            checked={consent}
            onCheckedChange={setConsent}
          >
            <Switch.Thumb className="w-switch-thumb" />
          </Switch.Root>
        </label>
        <div className="w-inline-actions">
          <button
            type="button"
            className="w-black-button"
            disabled={
              busy || !capabilities || !consent || text.trim().length < 3
            }
            onClick={find}
          >
            {busy ? "Finding location…" : "Find location"}
          </button>
          {active && (
            <button
              type="button"
              className="w-text-button"
              onClick={() =>
                onChange({
                  ...filters,
                  nearLatitude: undefined,
                  nearLongitude: undefined,
                  radiusMiles: undefined,
                  nearLabel: undefined,
                })
              }
            >
              Clear distance filter
            </button>
          )}
        </div>
        {message && (
          <p role="status" className="w-status" data-tone="caution">
            {message}
          </p>
        )}
        {places.length > 0 && (
          <ul className="w-near-results">
            {places.map((p, i) => (
              <li key={`${p.label}-${i}`}>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      location: undefined,
                      city: undefined,
                      state: undefined,
                      propertyId: undefined,
                      mapBounds: undefined,
                      nearLatitude: p.latitude,
                      nearLongitude: p.longitude,
                      radiusMiles: Number(radius),
                      nearLabel: p.label.slice(0, 200),
                    })
                  }
                >
                  {p.label}
                  <small>Search within {radius} miles</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {places.some((p) => p.provider === "geoapify") && (
          <a
            className="w-field-note"
            href="https://www.geoapify.com/"
            target="_blank"
            rel="noreferrer"
          >
            Geocoding by Geoapify · OpenStreetMap contributors
          </a>
        )}
      </div>
    </details>
  );
}
