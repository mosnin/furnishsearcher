"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  ActionLink,
  Button,
  CheckField,
  Input,
  Modal,
} from "@/components/ui-system/primitives";
import { Textarea } from "@/components/admin/admin-ui";
import { StarRating } from "@/components/star-rating";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
const day = (timestamp?: number) =>
  timestamp === undefined ? "" : new Date(timestamp).toISOString().slice(0, 10);
type Props = {
  listingId: Id<"listings">;
  landlordId: Id<"users">;
  landlordName: string;
  reviewerId: Id<"users">;
  isOpen: boolean;
  onClose: () => void;
  kind?: "property" | "traveler";
  subjectId?: Id<"users">;
  invitationId?: Id<"reviewInvitations">;
  bookingId?: Id<"bookingInquiries">;
  stayStart?: number;
  stayEnd?: number;
};
export function ReviewForm(p: Props) {
  const { isAuthenticated } = useConvexAuth();
  const context = useQuery(
    api.reviews.context,
    p.isOpen && isAuthenticated
      ? {
          listingId: p.listingId,
          kind: p.kind,
          subjectId: p.subjectId,
          invitationId: p.invitationId,
        }
      : "skip",
  );
  const create = useMutation(api.reviews.create);
  const [rating, setRating] = useState(0),
    [title, setTitle] = useState(""),
    [comment, setComment] = useState(""),
    [phone, setPhone] = useState(""),
    [start, setStart] = useState(day(p.stayStart)),
    [end, setEnd] = useState(day(p.stayEnd)),
    [evidence, setEvidence] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const existing = context?.existing,
    bookingId = existing?.bookingId ?? p.bookingId;
  useEffect(() => {
    if (!p.isOpen) return;
    setRating(existing?.rating ?? 0);
    setTitle(existing?.title ?? "");
    setComment(existing?.comment ?? "");
    setPhone(existing?.phone ?? "");
    setStart(day(existing?.stayStart ?? p.stayStart));
    setEnd(day(existing?.stayEnd ?? p.stayEnd));
    setEvidence(existing?.stayEvidence ?? "");
    setConfirmed(false);
    setError("");
  }, [p.isOpen, existing?._id, existing?.revision, p.stayStart, p.stayEnd]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await create({
        listingId: p.listingId,
        expectedRevision: existing?.revision,
        invitationId: existing?.invitationId ?? p.invitationId,
        landlordId: context?.landlordId ?? p.landlordId,
        reviewerId: p.reviewerId,
        kind: p.kind,
        subjectId: p.subjectId,
        title,
        rating,
        comment,
        phone,
        stayStart: Date.parse(`${start}T00:00:00Z`),
        stayEnd: Date.parse(`${end}T00:00:00Z`),
        bookingId,
        stayEvidence: evidence,
        experienceConfirmed: confirmed,
      });
      toast.success("Review sent for moderation. It is not public yet.");
      p.onClose();
    } catch (e) {
      setError(errorMessage(e, "Could not submit review."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={p.isOpen}
      onOpenChange={(value) => {
        if (!value && !busy) p.onClose();
      }}
      title={
        p.kind === "traveler" ? "Review your traveler" : "Review your stay"
      }
      description={`${context?.listingTitle ?? p.landlordName}. Reviews are checked by staff before they are published.`}
      className="ds-dialog--wide"
    >
      {!context ? (
        <div className="ds-dialog-body">
          <p className="ds-caption" role="status">
            Loading review status…
          </p>
        </div>
      ) : !context.canSubmit ? (
        <>
          <div className="ds-dialog-body">
            <p className="ds-caption">
              Your review is{" "}
              {existing?.status === "approved"
                ? "published"
                : existing?.status === "pending"
                  ? "in moderation"
                  : (existing?.status ?? "unavailable")}
              . Follow its status or ask for removal from your reviews.
            </p>
          </div>
          <footer className="ds-dialog-footer">
            <ActionLink href="/dashboard/reviews">Your reviews</ActionLink>
          </footer>
        </>
      ) : (
        <form onSubmit={submit}>
          <div className="ds-dialog-body ds-workshop-form">
            {existing?.status === "removed" && (
              <p className="ds-admin-note">
                Your previous review was removed. A replacement goes through
                moderation again and stays private until approved.
              </p>
            )}
            {existing?.moderationNote && (
              <p className="ds-admin-note">
                <strong>Staff feedback: </strong>
                {existing.moderationNote}
              </p>
            )}
            <div className="ds-field">
              <span>Rating</span>
              <StarRating rating={rating} interactive onChange={setRating} />
            </div>
            <label className="ds-field">
              Title
              <Input
                required
                minLength={3}
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label className="ds-field">
              Your review
              <Textarea
                required
                minLength={20}
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={5}
              />
              <small className="ds-caption">
                {comment.length}/1000. Leave out names, addresses, contact
                details, threats and promotion.
              </small>
            </label>
            <label className="ds-field">
              Private contact phone
              <Input
                type="tel"
                autoComplete="tel"
                required
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <small className="ds-caption">
                Only you and staff see this. Adding a number does not verify it.
              </small>
            </label>
            <div className="ds-admin-pair">
              <label className="ds-field">
                Check-in
                <Input
                  type="date"
                  required
                  readOnly={!!bookingId}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label className="ds-field">
                Check-out
                <Input
                  type="date"
                  required
                  readOnly={!!bookingId}
                  min={start}
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            {bookingId ? (
              <p className="ds-caption">
                Linked to your accepted request. Staff still check the stay and
                the content.
              </p>
            ) : (
              <label className="ds-field">
                Private stay details
                <Textarea
                  required
                  minLength={20}
                  maxLength={1000}
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="How the stay was arranged and confirmed. Leave out ID documents, payment details and private addresses."
                />
                <small className="ds-caption">
                  Stays arranged outside Getaway need staff review. Support may
                  ask for more information.
                </small>
              </label>
            )}
            <CheckField checked={confirmed} onCheckedChange={setConfirmed}>
              I stayed here myself. This review is accurate, has no private
              information, was not paid for or rewarded, and is not about my own
              property or one owned by a friend or relative.
            </CheckField>
            {error && (
              <p role="alert" className="ds-admin-alert">
                {error}
              </p>
            )}
          </div>
          <footer className="ds-dialog-footer">
            <Button variant="secondary" onClick={p.onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || rating < 1 || !confirmed}>
              {busy
                ? "Submitting…"
                : existing?.status === "removed"
                  ? "Submit replacement"
                  : "Submit for review"}
            </Button>
          </footer>
        </form>
      )}
    </Modal>
  );
}
