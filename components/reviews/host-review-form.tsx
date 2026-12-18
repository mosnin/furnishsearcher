"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Loader2, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { StarInput } from "./star-input";
import { BlindReviewNote } from "./blind-review-note";
import { REVIEW_MAX, REVIEW_MIN } from "./guest-review-form";

export interface HostReviewValues {
  rating: number;
  comment: string;
  wouldHostAgain?: boolean;
}

/** Presentational host review of a guest: rating, comment, would host again. */
export function HostReviewFields({
  guestName,
  onSubmit,
  onCancel,
}: {
  guestName?: string;
  onSubmit: (values: HostReviewValues) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [again, setAgain] = useState<boolean | undefined>(undefined);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const trimmed = comment.trim();
  const valid = rating > 0 && trimmed.length >= REVIEW_MIN && comment.length <= REVIEW_MAX;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    await onSubmit({ rating, comment: trimmed, wouldHostAgain: again });
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1.5">
        <p id="host-review-rating-label" className="text-sm font-medium leading-none text-foreground">
          How was {guestName ?? "your guest"} as a guest?
        </p>
        <StarInput labelledBy="host-review-rating-label" label="Guest rating" value={rating} onChange={setRating} />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-foreground">Would you host them again?</legend>
        <div className="flex gap-2">
          {[
            { v: true, label: "Yes", Icon: ThumbsUp },
            { v: false, label: "No", Icon: ThumbsDown },
          ].map(({ v, label, Icon }) => (
            <button
              key={label}
              type="button"
              aria-pressed={again === v}
              data-active={again === v}
              onClick={() => setAgain(again === v ? undefined : v)}
              className={cn(
                "press pop inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                again === v ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:bg-accent"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="host-review-comment">Your review</Label>
        <Textarea
          id="host-review-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={REVIEW_MAX}
          rows={4}
          placeholder="Communication, house rules, how they left the place…"
        />
        <p className="flex justify-between text-xs text-muted-foreground">
          <span>{trimmed.length < REVIEW_MIN ? `At least ${REVIEW_MIN} characters` : "Looks good"}</span>
          <span className="tabular-nums">
            {comment.length}/{REVIEW_MAX}
          </span>
        </p>
      </div>
      <BlindReviewNote />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy} className="min-h-11 sm:min-h-0">
            Not now
          </Button>
        )}
        <Button type="submit" disabled={!valid || busy} className="press min-h-11 sm:min-h-0">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
          Submit review
        </Button>
      </div>
    </form>
  );
}

/** Connected host review: api.reviews.reviewGuest. */
export function HostReviewForm({ bookingId, guestName, onDone, onCancel }: { bookingId: string; guestName?: string; onDone?: () => void; onCancel?: () => void }) {
  const reviewGuest = useMutation(api.reviews.reviewGuest);
  return (
    <HostReviewFields
      guestName={guestName}
      onCancel={onCancel}
      onSubmit={async (values) => {
        try {
          await reviewGuest({ bookingId: bookingId as Id<"bookings">, ...values });
          toast.success("Thanks! Your review will appear once your guest reviews too, or when the window closes.");
          onDone?.();
          return true;
        } catch (err) {
          toast.error(errorMessage(err));
          return false;
        }
      }}
    />
  );
}
