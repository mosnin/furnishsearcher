"use client";

import { useQuery } from "convex/react";
import { CalendarCheck } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { GuestReviewForm } from "@/components/reviews/guest-review-form";

/**
 * Compatibility wrapper kept for app/listings/[id]/page.tsx.
 * Reviews are tied to a completed booking (api.reviews.canReview -> bookingId), so the
 * old landlordId/reviewerId props are accepted but ignored. Prefer
 * components/reviews/{guest,host}-review-form directly in new code.
 */
interface ReviewFormProps {
  listingId: Id<"listings">;
  isOpen: boolean;
  onClose: () => void;
  landlordName?: string;
  listingTitle?: string;
  /** Deprecated; identity comes from the server. */
  landlordId?: Id<"users">;
  /** Deprecated; identity comes from the server. */
  reviewerId?: Id<"users">;
}

export function ReviewForm({ listingId, isOpen, onClose, landlordName, listingTitle }: ReviewFormProps) {
  const eligible = useQuery(api.reviews.canReview, isOpen ? { listingId } : "skip");

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Review your stay</DialogTitle>
          <DialogDescription>
            {landlordName ? `Share how your stay with ${landlordName} went.` : "Share how your stay went."}
          </DialogDescription>
        </DialogHeader>
        {eligible === undefined ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-10 w-32" />
          </div>
        ) : eligible.bookingId ? (
          <GuestReviewForm bookingId={eligible.bookingId} listingTitle={listingTitle} onDone={onClose} onCancel={onClose} />
        ) : (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
              <CalendarCheck className="h-5 w-5" aria-hidden />
            </span>
            <p className="max-w-xs text-sm text-muted-foreground">
              You can review this place within 14 days after a completed stay booked here.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default ReviewForm;
