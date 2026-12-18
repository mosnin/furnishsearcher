"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { Star } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { fmtExpiresIn, fmtRange } from "@/components/bookings/format";
import { ListingThumb } from "@/components/bookings/media";
import type { ListingCardLite, PublicUserLite } from "@/components/bookings/types";
import { ReviewDialog } from "./review-dialog";

export interface PendingReviewItem {
  bookingId: string;
  role: "guest" | "host";
  checkIn: number;
  checkOut: number;
  reviewWindowEndsAt: number;
  listing: ListingCardLite | null;
  otherUser: PublicUserLite | null;
}

/** Presentational prompt list for completed stays awaiting the caller's review. */
export function PendingReviewsList({ items, onReview }: { items: PendingReviewItem[]; onReview: (item: PendingReviewItem) => void }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="pending-reviews-heading" className="rounded-xl border border-warning/30 bg-warning/5 p-4 sm:p-5">
      <h2 id="pending-reviews-heading" className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
        <Star className="h-4 w-4 fill-warning text-warning" aria-hidden />
        {items.length === 1 ? "A review is waiting for you" : `${items.length} reviews are waiting for you`}
      </h2>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item.bookingId}>
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center">
              <ListingThumb src={item.listing?.photo} alt="" sizes="64px" className="hidden h-12 w-16 shrink-0 rounded-md sm:block" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {item.role === "guest" ? `Your stay at ${item.listing?.title ?? "a listing"}` : `Your guest ${item.otherUser?.name ?? ""}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {fmtRange(item.checkIn, item.checkOut)} · {fmtExpiresIn(item.reviewWindowEndsAt).replace("Expires", "Window closes")}
                </p>
              </div>
              <Button size="sm" className="press min-h-11 sm:min-h-0" onClick={() => onReview(item)}>
                {item.role === "guest" ? "Review stay" : "Review guest"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Connected: api.reviews.pendingReviews filtered to one side, with the review dialog. */
export function PendingReviews({ role }: { role?: "guest" | "host" }) {
  const rows = useQuery(api.reviews.pendingReviews, {});
  const [active, setActive] = useState<PendingReviewItem | null>(null);
  const items = (rows ?? []).filter((r) => !role || r.role === role);
  return (
    <>
      <PendingReviewsList items={items} onReview={setActive} />
      <ReviewDialog
        bookingId={active?.bookingId ?? null}
        role={active?.role ?? "guest"}
        open={active !== null}
        onOpenChange={(o) => !o && setActive(null)}
        listingTitle={active?.listing?.title}
        otherName={active?.otherUser?.name}
      />
    </>
  );
}
