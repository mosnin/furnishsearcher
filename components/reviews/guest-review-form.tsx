"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/errors";
import { StarInput } from "./star-input";
import { BlindReviewNote } from "./blind-review-note";

export const REVIEW_MAX = 2000;
export const REVIEW_MIN = 10;

const CATEGORIES = [
  { key: "cleanliness", label: "Cleanliness" },
  { key: "accuracy", label: "Accuracy" },
  { key: "communication", label: "Communication" },
  { key: "location", label: "Location" },
  { key: "value", label: "Value" },
] as const;

type CategoryKey = (typeof CATEGORIES)[number]["key"];

export interface GuestReviewValues {
  rating: number;
  comment: string;
  cleanliness?: number;
  accuracy?: number;
  communication?: number;
  location?: number;
  value?: number;
}

/** Presentational guest review of a stay: overall + 5 category ratings + comment. */
export function GuestReviewFields({
  listingTitle,
  onSubmit,
  onCancel,
}: {
  listingTitle?: string;
  /** Resolve true on success. */
  onSubmit: (values: GuestReviewValues) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [cats, setCats] = useState<Record<CategoryKey, number>>({ cleanliness: 0, accuracy: 0, communication: 0, location: 0, value: 0 });
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const trimmed = comment.trim();
  const valid = rating > 0 && trimmed.length >= REVIEW_MIN && comment.length <= REVIEW_MAX;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const values: GuestReviewValues = { rating, comment: trimmed };
    for (const c of CATEGORIES) if (cats[c.key]) values[c.key] = cats[c.key];
    await onSubmit(values);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1.5">
        <p id="guest-review-overall-label" className="text-sm font-medium leading-none text-foreground">
          Overall{listingTitle ? ` for ${listingTitle}` : ""}
        </p>
        <StarInput labelledBy="guest-review-overall-label" label="Overall rating" value={rating} onChange={setRating} />
      </div>
      <fieldset className="grid max-w-sm gap-y-1">
        <legend className="mb-2 text-sm font-medium text-foreground">Rate the details (optional)</legend>
        {CATEGORIES.map((c) => (
          <div key={c.key} className="flex items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">{c.label}</span>
            <StarInput size="sm" label={`${c.label} rating`} value={cats[c.key]} onChange={(n) => setCats((s) => ({ ...s, [c.key]: n }))} />
          </div>
        ))}
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="guest-review-comment">Your review</Label>
        <Textarea
          id="guest-review-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={REVIEW_MAX}
          rows={5}
          placeholder="What stood out? What should the next guest know?"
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

/** Connected guest review: api.reviews.create. */
export function GuestReviewForm({ bookingId, listingTitle, onDone, onCancel }: { bookingId: string; listingTitle?: string; onDone?: () => void; onCancel?: () => void }) {
  const create = useMutation(api.reviews.create);
  return (
    <GuestReviewFields
      listingTitle={listingTitle}
      onCancel={onCancel}
      onSubmit={async (values) => {
        try {
          await create({ bookingId: bookingId as Id<"bookings">, ...values });
          toast.success("Thanks! Your review will appear once your host reviews too, or when the window closes.");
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
