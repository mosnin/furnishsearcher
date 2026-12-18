import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarDays, MessageSquare, PawPrint, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtAgo, fmtRange, money, stayLength } from "./format";
import { ListingThumb } from "./media";
import { PartySummary } from "./party-summary";
import { ExpiresCountdown } from "./countdown";
import type { BookingLite, GuestReputationLite } from "./types";

/** Host-side booking request: who is asking, for what, and inline Accept / Decline. */
export function RequestCard({
  booking,
  reputation,
  actions,
  className,
}: {
  booking: BookingLite;
  /** undefined = loading/not shown, null = not visible to caller. */
  reputation?: GuestReputationLite | null;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <article className={cn("overflow-hidden rounded-xl border border-border bg-card shadow-sm", className)}>
      <div className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <PartySummary user={booking.guest} reputation={reputation ?? null} />
          {booking.expiresAt ? <ExpiresCountdown expiresAt={booking.expiresAt} /> : null}
        </div>

        <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-2.5">
          <ListingThumb src={booking.listing?.photo} alt="" sizes="56px" className="h-12 w-14 shrink-0 rounded-md" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{booking.listing?.title ?? "Listing"}</p>
            <p className="text-xs text-muted-foreground">Requested {fmtAgo(booking.createdAt)}</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Dates</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
              <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden />
              {fmtRange(booking.checkIn, booking.checkOut)}
            </dd>
            <dd className="text-xs text-muted-foreground">{stayLength(booking.checkIn, booking.checkOut)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Guests</dt>
            <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
              <Users className="h-4 w-4 text-muted-foreground" aria-hidden />
              {booking.guests}
              {booking.pets && (
                <span className="inline-flex items-center gap-1 font-normal text-muted-foreground">
                  <PawPrint className="h-3.5 w-3.5" aria-hidden />
                  pets
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Estimate</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">{money(booking.totalEstimate)}</dd>
            <dd className="text-xs tabular-nums text-muted-foreground">{money(booking.monthlyRate)}/mo</dd>
          </div>
        </dl>

        {booking.message && (
          <blockquote className="whitespace-pre-line break-words border-l-2 border-primary/30 pl-3 text-sm text-foreground">{booking.message}</blockquote>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-border bg-muted/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex gap-4 text-sm">
          <Link href={`/dashboard/bookings/${booking._id}`} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline sm:min-h-0">
            View details
          </Link>
          {booking.conversationId && (
            <Link
              href={`/dashboard/messages?conv=${booking.conversationId}`}
              className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline sm:min-h-0"
            >
              <MessageSquare className="h-4 w-4" aria-hidden />
              Message
            </Link>
          )}
        </div>
        {actions && <div className="flex flex-wrap gap-2 [&>*]:w-full sm:[&>*]:w-auto [&_button]:flex-1 sm:[&_button]:flex-none">{actions}</div>}
      </div>
    </article>
  );
}
