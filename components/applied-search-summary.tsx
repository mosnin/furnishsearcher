"use client";
import Link from "next/link";
import { X } from "@phosphor-icons/react";
import type { SearchFilters } from "../lib/search";
import { buildSearchUrl } from "../lib/search";
import { intentChips, removeChip } from "../lib/intent";

/**
 * The applied search as removable Getaway chips: place, property types, tags,
 * amenities, price, rooms, yes/no preferences and free words. Dates and
 * guests stay in the search pill, the map area on the map.
 */
export function AppliedSearchSummary({
  filters,
  onChange,
}: {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
}) {
  const chips = intentChips(filters);
  // A place on its own is already in the search pill.
  if (!chips.some((chip) => chip.key !== "place")) return null;
  return (
    <section aria-label="Applied search filters" className="w-applied-chips">
      {chips.map((chip) => (
        <button
          type="button"
          key={chip.key}
          className="w-intent-chip"
          aria-label={`Remove ${chip.label}`}
          onClick={() => onChange(removeChip(filters, chip.key))}
        >
          <span>{chip.label}</span>
          <X size={13} weight="bold" aria-hidden="true" />
        </button>
      ))}
      <Link
        className="w-text-button"
        href={buildSearchUrl(filters).replace(/^\/search/, "/search/guided")}
      >
        Refine preferences
      </Link>
    </section>
  );
}
