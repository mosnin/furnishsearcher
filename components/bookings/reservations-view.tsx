"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { BedDouble, CalendarCheck, CalendarX, History, Inbox, MessageSquare } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Reveal } from "@/components/motion";
import { PendingReviews } from "@/components/reviews/pending-reviews";
import { ReviewDialog } from "@/components/reviews/review-dialog";
import { BookingCard } from "./booking-card";
import { RequestCard } from "./request-card";
import { BookingActionBar } from "./booking-action-bar";
import { useBookingActions } from "./use-booking-actions";
import { BookingListSkeleton } from "./booking-list-skeleton";
import { EmptyState } from "./empty-state";
import { PageContainer, PageHeader } from "./page-header";
import type { BookingLite } from "./types";

export type ReservationTab = "requests" | "upcoming" | "active" | "past" | "cancelled";

const EMPTY: Record<ReservationTab, { icon: typeof Inbox; title: string; description: string }> = {
  requests: { icon: Inbox, title: "No requests right now", description: "New booking requests and offers awaiting a guest appear here." },
  upcoming: { icon: CalendarCheck, title: "No upcoming reservations", description: "Confirmed stays that haven't started yet appear here." },
  active: { icon: BedDouble, title: "No one is staying right now", description: "Guests currently checked in appear here." },
  past: { icon: History, title: "No past reservations", description: "Completed, declined and expired bookings are kept here." },
  cancelled: { icon: CalendarX, title: "No cancellations", description: "Cancelled bookings are listed here for your records." },
};

/** Split the three server groups into the host's five tabs. */
export function splitReservations(pending?: BookingLite[], upcoming?: BookingLite[], past?: BookingLite[]) {
  return {
    requests: pending,
    upcoming: upcoming?.filter((b) => b.status === "confirmed"),
    active: upcoming?.filter((b) => b.status === "active"),
    past: past?.filter((b) => b.status !== "cancelled"),
    cancelled: past?.filter((b) => b.status === "cancelled"),
  } satisfies Record<ReservationTab, BookingLite[] | undefined>;
}

function RequestItem({ booking }: { booking: BookingLite }) {
  const run = useBookingActions(booking._id);
  const reputation = useQuery(api.reviews.guestReputation, booking.guest ? { guestId: booking.guest._id as Id<"users"> } : "skip");
  return (
    <RequestCard
      booking={booking}
      reputation={reputation === undefined ? undefined : reputation}
      actions={<BookingActionBar actions={booking.actions} role="host" run={run} only={["accept", "decline"]} />}
    />
  );
}

function ReservationItem({ booking }: { booking: BookingLite }) {
  const run = useBookingActions(booking._id);
  const [reviewOpen, setReviewOpen] = useState(false);
  return (
    <>
      <BookingCard
        booking={booking}
        role="host"
        actions={
          <>
            {booking.conversationId && (
              <Link
                href={`/dashboard/messages?conv=${booking.conversationId}`}
                className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-input bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent sm:min-h-8 sm:rounded-lg"
              >
                <MessageSquare className="h-4 w-4" aria-hidden />
                Message
              </Link>
            )}
            <BookingActionBar compact actions={booking.actions} role="host" run={run} only={["review"]} onReview={() => setReviewOpen(true)} />
          </>
        }
      />
      <ReviewDialog bookingId={booking._id} role="host" open={reviewOpen} onOpenChange={setReviewOpen} otherName={booking.guest?.name} />
    </>
  );
}

/** Presentational list for one host tab. */
export function ReservationList({
  items,
  tab,
  renderRequest,
  renderItem,
}: {
  items: BookingLite[] | undefined;
  tab: ReservationTab;
  renderRequest?: (b: BookingLite) => ReactNode;
  renderItem?: (b: BookingLite) => ReactNode;
}) {
  if (items === undefined) return <BookingListSkeleton />;
  if (!items.length) {
    const e = EMPTY[tab];
    return (
      <EmptyState
        icon={e.icon}
        title={e.title}
        description={e.description}
        action={
          tab === "requests" ? (
            <Link href="/dashboard/landlord/listings" className="press inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90">
              Manage listings
            </Link>
          ) : undefined
        }
      />
    );
  }
  const requests = tab === "requests" ? items.filter((b) => b.status === "requested") : [];
  const others = tab === "requests" ? items.filter((b) => b.status !== "requested") : items;
  return (
    <div className="space-y-6">
      {requests.length > 0 && (
        <ul className="space-y-4">
          {requests.map((b, i) => (
            <Reveal as="li" key={b._id} index={i}>
              {renderRequest ? renderRequest(b) : <RequestCard booking={b} />}
            </Reveal>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <div className="space-y-3">
          {tab === "requests" && <h2 className="text-sm font-semibold text-foreground">Waiting on the guest</h2>}
          <ul className="space-y-4">
            {others.map((b, i) => (
              <Reveal as="li" key={b._id} index={i}>
                {renderItem ? renderItem(b) : <BookingCard booking={b} role="host" />}
              </Reveal>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const TABS: { value: ReservationTab; label: string }[] = [
  { value: "requests", label: "Requests" },
  { value: "upcoming", label: "Upcoming" },
  { value: "active", label: "Active" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
];

/** Connected host reservations page: api.bookings.hostReservations by group. */
export function ReservationsView() {
  const pending = useQuery(api.bookings.hostReservations, { group: "pending" });
  const upcoming = useQuery(api.bookings.hostReservations, { group: "upcoming" });
  const past = useQuery(api.bookings.hostReservations, { group: "past" });
  const [tab, setTab] = useState<ReservationTab>("requests");
  const data = splitReservations(pending, upcoming, past);
  const requestCount = pending?.filter((b) => b.status === "requested" && b.actions.includes("accept")).length ?? 0;

  return (
    <PageContainer>
      <PageHeader
        title="Reservations"
        description="Respond to requests and keep track of every stay at your places."
        actions={
          <Link href="/dashboard/messages" className="press inline-flex h-10 items-center gap-2 rounded-xl border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent">
            <MessageSquare className="h-4 w-4" aria-hidden />
            Inbox
          </Link>
        }
      />
      <PendingReviews role="host" />
      <Tabs value={tab} onValueChange={(v) => setTab(v as ReservationTab)}>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="h-auto">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="min-h-9">
                {t.label}
                {t.value === "requests" && requestCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">{requestCount}</span>
                )}
                {t.value === "active" && (data.active?.length ?? 0) > 0 && (
                  <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold tabular-nums text-primary">{data.active!.length}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {TABS.map((t) => (
          <TabsContent key={t.value} value={t.value} className="mt-5">
            <ReservationList items={data[t.value]} tab={t.value} renderRequest={(b) => <RequestItem booking={b} />} renderItem={(b) => <ReservationItem booking={b} />} />
          </TabsContent>
        ))}
      </Tabs>
    </PageContainer>
  );
}
