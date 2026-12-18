"use client";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Link from "next/link";
import { CaretRight } from "@phosphor-icons/react";
import { formatPrice } from "@/lib/utils";
export function PropertyUnits({
  propertyGroupId,
  currentId,
}: {
  propertyGroupId: Id<"properties">;
  currentId: Id<"listings">;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.units.publicUnits,
    { propertyGroupId },
    { initialNumItems: 5 },
  );
  const others = results.filter((l) => l._id !== currentId);
  return (
    <div className="w-property-units">
      <h2>Rental spaces at this property</h2>
      <p className="w-property-muted">
        Each space has its own availability and rent. Check dates on the space
        you want to rent.
      </p>
      {others.length > 0 && (
        <ul>
          {others.map((l) => (
            <li key={l._id}>
              <Link href={`/listings/${l._id}`}>
                <span>
                  <strong>{l.unitName ?? l.title}</strong>
                  <small>
                    {formatPrice(l.price)} per month · {l.bedrooms}{" "}
                    {l.bedrooms === 1 ? "bedroom" : "bedrooms"}
                  </small>
                </span>
                <CaretRight size={16} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!others.length && status === "Exhausted" && (
        <p className="w-property-muted">
          No other published spaces are currently shown.
        </p>
      )}
      <div className="w-property-units-actions">
        {status === "CanLoadMore" && (
          <button className="w-property-pill" onClick={() => loadMore(5)}>
            More spaces
          </button>
        )}
        <Link
          className="w-property-inline-link"
          href={`/search?propertyGroupId=${propertyGroupId}`}
        >
          Search this property with dates and filters
        </Link>
      </div>
    </div>
  );
}
