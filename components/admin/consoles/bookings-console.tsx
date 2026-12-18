"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { usePaginatedQuery, useQuery } from "convex/react";
import { ArrowRight, CalendarDays } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { AdminPageHeader } from "../page-header";
import { DataTable, type Column } from "../data-table";
import { EmptyState } from "../empty-state";
import { FilterTabs } from "../filter-tabs";
import { Thumb } from "../media";
import { BOOKING_LABEL, BOOKING_STATUSES, BookingStatusBadge, type BookingStatus } from "../status-badge";
import { formatCount, formatMoney, formatUtcDate } from "../format";

type Row = FunctionReturnType<typeof api.admin.listBookings>["page"][number];

export function bookingColumns(): Column<Row>[] {
  return [
    {
      key: "listing",
      header: "Listing",
      skeleton: "w-48",
      cell: (b) => (
        <Link
          href={`/dashboard/bookings/${b._id}`}
          className="flex min-w-0 max-w-[11rem] items-center gap-3 min-[400px]:max-w-[14rem] sm:max-w-[20rem] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Thumb src={b.listing?.photo} className="h-10 w-14" sizes="56px" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-foreground">{b.listing?.title ?? "Deleted listing"}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {formatUtcDate(b.checkIn)} – {formatUtcDate(b.checkOut)}
            </span>
          </span>
        </Link>
      ),
    },
    {
      key: "guest",
      header: "Guest",
      hideBelow: "md",
      cell: (b) => (
        <span className="block max-w-[12rem]">
          <span className="block truncate text-sm text-foreground">{b.guest?.name ?? "Unknown"}</span>
          <span className="block truncate text-xs text-muted-foreground">{b.guest?.email}</span>
        </span>
      ),
    },
    {
      key: "host",
      header: "Host",
      hideBelow: "lg",
      cell: (b) => (
        <span className="block max-w-[12rem]">
          <span className="block truncate text-sm text-foreground">{b.host?.name ?? "Unknown"}</span>
          <span className="block truncate text-xs text-muted-foreground">{b.host?.email}</span>
        </span>
      ),
    },
    {
      key: "rate",
      header: "Monthly",
      hideBelow: "sm",
      align: "right",
      skeleton: "w-14",
      cell: (b) => <span className="tabular-nums text-sm text-foreground">{formatMoney(b.monthlyRate)}</span>,
    },
    { key: "status", header: "Status", hideBelow: "sm", skeleton: "w-20", cell: (b) => <BookingStatusBadge status={b.status} /> },
    {
      key: "open",
      header: <span className="sr-only">Open</span>,
      align: "right",
      skeleton: "w-8",
      cell: (b) => (
        <Link
          href={`/dashboard/bookings/${b._id}`}
          aria-label={`Open booking for ${b.listing?.title ?? "listing"}`}
          className="press inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-fast hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9 sm:w-9"
        >
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      ),
    },
  ];
}

export function BookingsConsole() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("status") as BookingStatus | null;
  const status: BookingStatus = raw && BOOKING_STATUSES.includes(raw) ? raw : "requested";
  const overview = useQuery(api.admin.overview);
  const { results, status: pageStatus, loadMore } = usePaginatedQuery(api.admin.listBookings, { status }, { initialNumItems: 25 });

  const tabs = BOOKING_STATUSES.map((s) => ({
    value: s,
    label: BOOKING_LABEL[s],
    count: overview ? formatCount(overview.bookingsByStatus[s]) : undefined,
  }));

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Bookings"
        description="Every booking by status, newest check-in first. Open one to see the full timeline and messages."
      />
      <FilterTabs
        id="bookings"
        label="Booking status"
        tabs={tabs}
        value={status}
        onChange={(v) => router.replace(`${pathname}?status=${v}`, { scroll: false })}
      />
      <DataTable
        caption={`Bookings: ${BOOKING_LABEL[status]}`}
        panelId="bookings-panel"
        columns={bookingColumns()}
        rows={pageStatus === "LoadingFirstPage" ? undefined : results}
        getRowId={(b) => b._id}
        status={pageStatus}
        onLoadMore={() => loadMore(25)}
        onRowClick={(b) => router.push(`/dashboard/bookings/${b._id}`)}
        empty={
          <EmptyState
            icon={CalendarDays}
            title={`No ${BOOKING_LABEL[status].toLowerCase()} bookings`}
            body="Pick another status to see more."
          />
        }
      />
    </div>
  );
}
