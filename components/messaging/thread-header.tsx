import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtRange, money } from "@/components/bookings/format";
import { ListingThumb, PersonAvatar } from "@/components/bookings/media";
import { StatusBadge } from "@/components/bookings/status-badge";
import { ExpiresCountdown } from "@/components/bookings/countdown";
import type { ConversationLite } from "./types";

/** Thread top bar: back (mobile), other party with presence, actions menu. */
export function ThreadHeader({
  conversation: c,
  online,
  typing,
  realtime,
  onBack,
  menu,
}: {
  conversation: ConversationLite;
  /** Only meaningful when realtime is enabled. */
  online?: boolean;
  typing?: boolean;
  realtime?: boolean;
  onBack?: () => void;
  menu?: ReactNode;
}) {
  const subtitle = typing ? "Typing…" : realtime && online ? "Online now" : c.myRole === "host" ? "Guest" : "Host";
  return (
    <div className="flex items-center gap-2 border-b border-border bg-card px-2 py-2 sm:px-4">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="press flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </button>
      )}
      <PersonAvatar name={c.otherUser?.name} src={c.otherUser?.avatar} size="md" online={realtime ? !!online : undefined} className={onBack ? "" : "ml-2 md:ml-0"} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-foreground">{c.otherUser?.name ?? "Member"}</p>
        <p className={cn("truncate text-xs", typing || (realtime && online) ? "text-foreground" : "text-muted-foreground")} aria-live="polite">
          {subtitle}
        </p>
      </div>
      {menu}
    </div>
  );
}

/** Booking context strip under the header: listing, dates, status and the next CTA. */
export function BookingContextBar({ conversation: c, offerAction, className }: { conversation: ConversationLite; offerAction?: ReactNode; className?: string }) {
  const b = c.activeBooking;
  const pending = b && (b.status === "requested" || b.status === "offered" || b.status === "accepted");
  return (
    <div className={cn("flex items-center gap-3 border-b border-border bg-muted/40 px-3 py-2.5 sm:px-4", className)}>
      <ListingThumb src={c.listing?.photo} alt="" sizes="56px" className="hidden h-10 w-14 shrink-0 rounded-md sm:block" />
      <div className="min-w-0 flex-1">
        {c.listing ? (
          <Link href={`/listings/${c.listing._id}`} className="block truncate text-sm font-medium text-foreground underline-offset-4 hover:underline">
            {c.listing.title}
          </Link>
        ) : (
          <p className="truncate text-sm font-medium text-muted-foreground">Listing no longer available</p>
        )}
        {b ? (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden />
              {fmtRange(b.checkIn, b.checkOut)}
            </span>
            <span className="tabular-nums">{money(b.monthlyRate)}/mo</span>
            <StatusBadge status={b.status} size="xs" />
            {pending && b.expiresAt ? <ExpiresCountdown expiresAt={b.expiresAt} className="py-0 text-[11px]" /> : null}
          </div>
        ) : (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {c.listing ? `${c.listing.city}, ${c.listing.state}` : ""}
            {c.listing?.price ? ` · ${money(c.listing.price)}/mo` : ""}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {b ? (
          <Link
            href={`/dashboard/bookings/${b._id}`}
            className="press inline-flex min-h-11 items-center rounded-xl border border-input bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent sm:min-h-9"
          >
            {c.myRole === "host" && b.status === "requested" ? "Respond" : c.myRole === "guest" && (b.status === "offered" || b.status === "accepted") ? "Review & confirm" : "View booking"}
          </Link>
        ) : c.myRole === "guest" && c.listing ? (
          <Link
            href={`/listings/${c.listing._id}`}
            className="press inline-flex min-h-11 items-center rounded-xl bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 sm:min-h-9"
          >
            Request to book
          </Link>
        ) : null}
        {offerAction}
      </div>
    </div>
  );
}
