"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { SearchX } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { ContactModal } from "@/components/contact-modal";
import { ReportDialog } from "@/components/report-dialog";
import { ListingDetailView } from "@/components/listing/listing-detail-view";
import { ListingDetailSkeleton } from "@/components/listing/listing-sections";
import { signInHref, useCurrentHref, useSavedListings } from "@/components/listing/use-saved-listings";
import type { ListingDetail, ListingReview } from "@/components/listing/types";
import type { DayRange } from "@/components/listing/dates";
import { useCurrentUser } from "@/hooks/use-current-user";

const SESSION_KEY = "ff_view_session";

/** Stable per-tab id for view de-duplication (8..100 chars of [A-Za-z0-9_-]). */
function viewSessionKey() {
  try {
    let key = sessionStorage.getItem(SESSION_KEY);
    if (!key || !/^[A-Za-z0-9_-]{8,100}$/.test(key)) {
      key = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
      sessionStorage.setItem(SESSION_KEY, key);
    }
    return key;
  } catch {
    return null;
  }
}

export default function ListingClient({ id, initial }: { id: string; initial?: ListingDetail }) {
  const router = useRouter();
  const href = useCurrentHref();
  const listingId = id as Id<"listings">;
  const { isAuthenticated } = useCurrentUser();

  const live = useQuery(api.listings.getById, { id: listingId });
  const listing = (live === undefined ? initial : live) as ListingDetail | null | undefined;

  const booked = useQuery(api.bookings.bookedRanges, { listingId });
  const blocks = useQuery(api.availability.getByListing, { listingId });
  const reviews = usePaginatedQuery(api.reviews.byListing, { listingId }, { initialNumItems: 6 });
  const { savedSet, toggle } = useSavedListings();
  const recordView = useMutation(api.listings.recordView);

  const [contactOpen, setContactOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  // Count one view per tab session per listing; the server also rate-limits and skips owners.
  const active = listing?.status === "active";
  useEffect(() => {
    if (!active) return;
    const key = viewSessionKey();
    if (!key) return;
    const flag = `ff_viewed_${id}`;
    try {
      if (sessionStorage.getItem(flag)) return;
      sessionStorage.setItem(flag, "1");
    } catch {
      return;
    }
    recordView({ listingId, sessionKey: key }).catch(() => undefined);
  }, [active, id, listingId, recordView]);

  const bookedRanges = useMemo<DayRange[]>(() => (booked ?? []).map((r) => ({ start: r.start, end: r.end })), [booked]);
  const calendarBlocks = useMemo(
    () => (blocks ?? []).map((b) => ({ startDate: b.startDate, endDate: b.endDate, type: b.type as string })),
    [blocks]
  );
  // bookings.bookedRanges returns every availability block (host-blocked ones too) without a
  // type, while availability.getByListing returns the same blocks typed. Only pass ranges the
  // typed list does not already cover, so host-blocked days are not shown as "Booked".
  const calendarBooked = useMemo<DayRange[]>(() => {
    if (blocks === undefined) return [];
    const typed = new Set(calendarBlocks.map((b) => `${b.startDate}:${b.endDate}`));
    return bookedRanges.filter((r) => !typed.has(`${r.start}:${r.end}`));
  }, [blocks, calendarBlocks, bookedRanges]);
  const blocked = useMemo<DayRange[]>(
    () => [...bookedRanges, ...calendarBlocks.map((b) => ({ start: b.startDate, end: b.endDate }))],
    [bookedRanges, calendarBlocks]
  );

  if (listing === undefined) return <ListingDetailSkeleton />;
  if (listing === null) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <SearchX className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-foreground">This listing isn&apos;t available</h1>
        <p className="mt-1 text-sm text-muted-foreground">It may have been booked up or taken down by the host.</p>
        <Button asChild className="press mt-6">
          <Link href="/search">Browse homes</Link>
        </Button>
      </div>
    );
  }

  const requireAuth = (fn: () => void) => () => {
    if (!isAuthenticated) {
      router.push(signInHref(href));
      return;
    }
    fn();
  };

  const reviewsStatus = reviews.status === "LoadingFirstPage" ? "loading" : reviews.status === "CanLoadMore" ? "more" : "done";

  return (
    <>
      <ListingDetailView
        listing={listing}
        blocked={blocked}
        calendarBlocks={calendarBlocks}
        bookedRanges={calendarBooked}
        reviews={reviews.results as unknown as ListingReview[]}
        reviewsStatus={reviewsStatus}
        onLoadMoreReviews={() => reviews.loadMore(6)}
        isSignedIn={isAuthenticated}
        saved={savedSet.has(id)}
        onToggleSave={() => toggle(id)}
        onMessageHost={requireAuth(() => setContactOpen(true))}
        onReport={requireAuth(() => setReportOpen(true))}
        currentHref={href}
      />
      <ContactModal
        open={contactOpen}
        onOpenChange={setContactOpen}
        listingId={id}
        listingTitle={listing.title}
        hostName={listing.host?.name}
      />
      <ReportDialog targetType="listing" targetId={id} open={reportOpen} onOpenChange={setReportOpen} />
    </>
  );
}
