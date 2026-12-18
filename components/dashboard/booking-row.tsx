import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { StatusBadge } from "@/components/bookings/status-badge";
import type { BookingStatus } from "@/components/bookings/types";
import { ListingThumb } from "@/components/bookings/media";
import { fmtRange } from "@/components/bookings/format";

export interface BookingRowData {
  _id: string;
  status: BookingStatus;
  checkIn: number;
  checkOut: number;
  listingTitle: string;
  photo?: string | null;
  /** Guest name for hosts, host name for guests. */
  otherName?: string;
}

/** Compact booking line linking to /dashboard/bookings/[id]. */
export function BookingRow({ booking: b, otherLabel }: { booking: BookingRowData; otherLabel: "Guest" | "Host" }) {
  return (
    <Link
      href={`/dashboard/bookings/${b._id}`}
      className="group flex min-h-[64px] items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-fast hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ListingThumb src={b.photo} alt="" sizes="64px" className="h-12 w-16 shrink-0 rounded-md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{b.listingTitle}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {fmtRange(b.checkIn, b.checkOut)}
          {b.otherName ? ` · ${otherLabel}: ${b.otherName}` : ""}
        </span>
      </span>
      <StatusBadge status={b.status} size="xs" className="hidden sm:inline-flex" />
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

type RawBooking = {
  _id: string;
  status: BookingStatus;
  checkIn: number;
  checkOut: number;
  listing: { title: string; photos?: string[] } | null;
  guest?: { name?: string } | null;
  host?: { name?: string } | null;
};

export function toBookingRow(b: RawBooking, side: "host" | "guest"): BookingRowData {
  return {
    _id: b._id,
    status: b.status,
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    listingTitle: b.listing?.title ?? "Listing removed",
    photo: b.listing?.photos?.[0] ?? null,
    otherName: (side === "host" ? b.guest?.name : b.host?.name) ?? undefined,
  };
}
