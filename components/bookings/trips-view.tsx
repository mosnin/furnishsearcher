"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "convex/react";
import { CalendarCheck, Clock, History, MessageSquare, Search } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Reveal } from "@/components/motion";
import { PendingReviews } from "@/components/reviews/pending-reviews";
import { ReviewDialog } from "@/components/reviews/review-dialog";
import { BookingCard } from "./booking-card";
import { BookingActionBar } from "./booking-action-bar";
import { useBookingActions } from "./use-booking-actions";
import { BookingListSkeleton } from "./booking-list-skeleton";
import { EmptyState } from "./empty-state";
import { PageContainer, PageHeader } from "./page-header";
import type { BookingLite } from "./types";

type TripTab = "upcoming" | "pending" | "past";

const EMPTY: Record<TripTab, { icon: typeof Clock; title: string; description: string }> = {
  upcoming: { icon: CalendarCheck, title: "No upcoming trips", description: "Confirmed stays show up here with check-in details." },
  pending: { icon: Clock, title: "No open requests", description: "Requests and host offers waiting on a response appear here." },
  past: { icon: History, title: "No past trips yet", description: "Completed, declined and cancelled bookings are kept here." },
};

function MessageLink({ conversationId }: { conversationId?: string }) {
  if (!conversationId) return null;
  return (
    <Link
      href={`/dashboard/messages?conv=${conversationId}`}
      className="press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-input bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent sm:min-h-8 sm:rounded-lg"
    >
      <MessageSquare className="h-4 w-4" aria-hidden />
      Message
    </Link>
  );
}

function TripItem({ booking }: { booking: BookingLite }) {
  const run = useBookingActions(booking._id);
  const [reviewOpen, setReviewOpen] = useState(false);
  return (
    <>
      <BookingCard
        booking={booking}
        role="guest"
        actions={
          <>
            <MessageLink conversationId={booking.conversationId} />
            <BookingActionBar compact actions={booking.actions} role="guest" run={run} only={["confirm", "withdraw", "review"]} onReview={() => setReviewOpen(true)} />
          </>
        }
      />
      <ReviewDialog bookingId={booking._id} role="guest" open={reviewOpen} onOpenChange={setReviewOpen} listingTitle={booking.listing?.title} />
    </>
  );
}

/** Presentational list for one tab (gallery renders this with fixtures). */
export function TripList({ trips, tab, renderItem }: { trips: BookingLite[] | undefined; tab: TripTab; renderItem?: (b: BookingLite) => React.ReactNode }) {
  if (trips === undefined) return <BookingListSkeleton />;
  if (!trips.length) {
    const e = EMPTY[tab];
    return (
      <EmptyState
        icon={e.icon}
        title={e.title}
        description={e.description}
        action={
          <Link href="/search" className="press inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90">
            <Search className="h-4 w-4" aria-hidden />
            Find a place
          </Link>
        }
      />
    );
  }
  return (
    <ul className="space-y-4">
      {trips.map((b, i) => (
        <Reveal as="li" key={b._id} index={i}>
          {renderItem ? renderItem(b) : <BookingCard booking={b} role="guest" />}
        </Reveal>
      ))}
    </ul>
  );
}

function count(n: number | undefined) {
  return n ? <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold tabular-nums text-primary">{n}</span> : null;
}

/** Connected guest trips page: api.bookings.myTrips by group. */
export function TripsView() {
  const upcoming = useQuery(api.bookings.myTrips, { group: "upcoming" });
  const pending = useQuery(api.bookings.myTrips, { group: "pending" });
  const past = useQuery(api.bookings.myTrips, { group: "past" });
  const [tab, setTab] = useState<TripTab>("upcoming");
  const data: Record<TripTab, BookingLite[] | undefined> = { upcoming, pending, past };
  const needsAction = pending?.filter((b) => b.actions.includes("confirm")).length ?? 0;

  return (
    <PageContainer>
      <PageHeader title="Trips" description="Your requests, upcoming stays and past bookings." />
      <PendingReviews role="guest" />
      <Tabs value={tab} onValueChange={(v) => setTab(v as TripTab)}>
        <TabsList className="h-auto w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="upcoming" className="min-h-9 flex-1 sm:flex-none">
            Upcoming{count(upcoming?.length)}
          </TabsTrigger>
          <TabsTrigger value="pending" className="min-h-9 flex-1 sm:flex-none">
            Pending{count(pending?.length)}
            {needsAction > 0 && (
              <span className="ml-1 h-2 w-2 rounded-full bg-warning">
                <span className="sr-only">{`, ${needsAction} need${needsAction === 1 ? "s" : ""} your confirmation`}</span>
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="past" className="min-h-9 flex-1 sm:flex-none">
            Past
          </TabsTrigger>
        </TabsList>
        {(Object.keys(data) as TripTab[]).map((t) => (
          <TabsContent key={t} value={t} className="mt-5">
            <TripList trips={data[t]} tab={t} renderItem={(b) => <TripItem booking={b} />} />
          </TabsContent>
        ))}
      </Tabs>
    </PageContainer>
  );
}
