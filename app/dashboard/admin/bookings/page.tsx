"use client";

import { useState } from "react";
import Link from "next/link";
import { usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  PageHeader,
  Panel,
  SelectField,
  Empty,
  Status,
} from "@/components/ui-system/primitives";
import { DirectoryFoot, formatStayDate } from "@/components/admin/admin-ui";
import { formatDate } from "@/lib/utils";

type Filter =
  | "all"
  | "pending"
  | "offered"
  | "accepted"
  | "declined"
  | "withdrawn"
  | "cancelled"
  | "expired";

const states: Record<
  Exclude<Filter, "all">,
  { label: string; tone: "neutral" | "positive" | "caution" | "critical" }
> = {
  pending: { label: "Awaiting owner", tone: "caution" },
  offered: { label: "Offer sent", tone: "caution" },
  accepted: { label: "Accepted", tone: "positive" },
  declined: { label: "Declined", tone: "critical" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
};
const options = [
  { value: "all", label: "Any status" },
  ...Object.entries(states).map(([value, s]) => ({ value, label: s.label })),
];

export default function AdminBookingsPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.bookings,
    filter === "all" ? {} : { status: filter },
    { initialNumItems: 25 },
  );
  return (
    <div className="ds-page">
      <PageHeader
        title="Stay requests"
        description="Booking requests and owner offers across the platform, newest first. Property owners and travelers settle stays between themselves."
      />
      <Panel>
        <div className="ds-admin-filters">
          <SelectField
            label="Status"
            value={filter}
            onValueChange={(value) => setFilter(value as Filter)}
            options={options}
          />
        </div>
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading stay requests…" />
        ) : !results.length ? (
          <Empty title="No stay requests">
            {filter === "all"
              ? "Requests appear here when travelers ask to book."
              : "No requests have this status."}
          </Empty>
        ) : (
          <div
            className="ds-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Stay requests"
          >
            <table className="ds-table ds-admin-table">
              <thead>
                <tr>
                  <th>Listing</th>
                  <th>Traveler</th>
                  <th>Owner</th>
                  <th>Stay</th>
                  <th>Status</th>
                  <th>Sent</th>
                </tr>
              </thead>
              <tbody>
                {results.map((row) => (
                  <tr key={row._id}>
                    <td>
                      <Link href={`/listings/${row.listingId}`}>
                        <strong>{row.listingTitle}</strong>
                      </Link>
                      <small>{row.listingCity}</small>
                    </td>
                    <td>
                      {row.tenantName}
                      <small>
                        {row.occupants === 1
                          ? "1 guest"
                          : `${row.occupants} guests`}
                      </small>
                    </td>
                    <td>{row.landlordName}</td>
                    <td>
                      {formatStayDate(row.moveIn)}
                      <small>to {formatStayDate(row.moveOut)}</small>
                    </td>
                    <td>
                      <Status tone={states[row.status].tone}>
                        {states[row.status].label}
                      </Status>
                      {row.origin === "offer" && (
                        <small>From an owner offer</small>
                      )}
                    </td>
                    <td>{formatDate(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <DirectoryFoot
          status={status}
          loaded={results.length}
          noun={results.length === 1 ? "request" : "requests"}
          onMore={() => loadMore(25)}
        />
      </Panel>
    </div>
  );
}
