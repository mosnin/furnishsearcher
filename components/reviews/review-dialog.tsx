"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { GuestReviewForm } from "./guest-review-form";
import { HostReviewForm } from "./host-review-form";

/** Opens the right review form for the caller's side of a completed booking. */
export function ReviewDialog({
  bookingId,
  role,
  open,
  onOpenChange,
  listingTitle,
  otherName,
}: {
  bookingId: string | null;
  role: "guest" | "host";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingTitle?: string;
  otherName?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{role === "guest" ? "Review your stay" : `Review ${otherName ?? "your guest"}`}</DialogTitle>
          <DialogDescription>
            {role === "guest" ? "Your review helps future guests and gives your host useful feedback." : "Your review is shared with the guest and with hosts they request to book with."}
          </DialogDescription>
        </DialogHeader>
        {bookingId &&
          (role === "guest" ? (
            <GuestReviewForm bookingId={bookingId} listingTitle={listingTitle} onDone={() => onOpenChange(false)} onCancel={() => onOpenChange(false)} />
          ) : (
            <HostReviewForm bookingId={bookingId} guestName={otherName} onDone={() => onOpenChange(false)} onCancel={() => onOpenChange(false)} />
          ))}
      </DialogContent>
    </Dialog>
  );
}
