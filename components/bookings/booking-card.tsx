import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, PawPrint, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtRange, money, nextStep, stayLength } from "./format";
import { ListingThumb, PersonAvatar } from "./media";
import { StatusBadge } from "./status-badge";
import { ExpiresCountdown } from "./countdown";
import type { BookingLite } from "./types";

/**
 * Trip (guest) or reservation (host) card. The title links to the booking detail;
 * `actions` renders in the footer above the link overlay so buttons stay clickable.
 */
export function BookingCard({
  booking,
  role,
  actions,
  className,
}: {
  booking: BookingLite;
  role: "guest" | "host";
  actions?: ReactNode;
  className?: string;
}) {
  const other = role === "guest" ? booking.host : booking.guest;
  const step = nextStep(booking.status, role);
  const pending = booking.status === "requested" || booking.status === "offered" || booking.status === "accepted";
  return (
    <article className={cn("lift group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm sm:flex-row", className)}>
      <ListingThumb
        src={booking.listing?.photo}
        alt=""
        sizes="(min-width: 640px) 208px, 100vw"
        zoom
        className="aspect-[16/9] w-full shrink-0 sm:aspect-auto sm:h-auto sm:w-52"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-[15px] font-semibold text-foreground">
              <Link
                href={`/dashboard/bookings/${booking._id}`}
                className="rounded-sm after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {booking.listing?.title ?? "Listing no longer available"}
              </Link>
            </h3>
            {booking.listing && (
              <p className="truncate text-sm text-muted-foreground">
                {booking.listing.city}, {booking.listing.state}
              </p>
            )}
          </div>
          <StatusBadge status={booking.status} />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden />
            {fmtRange(booking.checkIn, booking.checkOut)}
          </span>
          <span className="text-muted-foreground">{stayLength(booking.checkIn, booking.checkOut)}</span>
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <Users className="h-4 w-4" aria-hidden />
            {booking.guests} guest{booking.guests === 1 ? "" : "s"}
          </span>
          {booking.pets && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <PawPrint className="h-4 w-4" aria-hidden />
              Pets
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {other && <PersonAvatar name={other.name} src={other.avatar} size="xs" />}
            <p className="min-w-0 truncate text-sm text-muted-foreground">
              {other ? <span className="text-foreground">{role === "guest" ? `Hosted by ${other.name}` : other.name}</span> : null}
              {other ? " · " : ""}
              <span className="tabular-nums">{money(booking.monthlyRate)}/mo</span>
            </p>
          </div>
          {pending && booking.expiresAt ? <ExpiresCountdown expiresAt={booking.expiresAt} /> : null}
        </div>

        {(step || actions) && (
          <div className="mt-auto flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
            {step && <p className="text-sm text-muted-foreground">{step}</p>}
            {actions && <div className="relative z-10 flex flex-wrap gap-2">{actions}</div>}
          </div>
        )}
      </div>
    </article>
  );
}
