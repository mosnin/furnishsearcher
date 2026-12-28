"use client";
import { previewOnly } from "../lib/preview-services";
import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { ArrowSquareOut, MapPin } from "@phosphor-icons/react";
import {
  Button,
  Input,
  Modal,
  Status,
} from "@/components/ui-system/primitives";
import { Textarea } from "@/components/admin/admin-ui";
import { PublicationStatus } from "./publication-status";
import { VideoPlayer } from "./listing-video";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
export function StaffListingReview({ id }: { id: Id<"listings"> }) {
  const [open, setOpen] = useState(false),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  const focus = useRef<HTMLElement | null>(null);
  const state = useQuery(api.publication.getReadiness, open ? { id } : "skip"),
    approve = useMutation(api.listings.approveListing),
    reject = useMutation(api.listings.rejectListing);
  const identity = useQuery(
    api.identity.forListing,
    open ? { listingId: id } : "skip",
  );
  // Ready videos, shown to staff even while the listing is pending (D7).
  const videos = useQuery(
    api.media.forListing,
    open ? { listingId: id } : "skip",
  );
  const reviewIdentity = useMutation(api.identity.review);
  const [accountId, setAccountId] = useState(""),
    [workflowId, setWorkflowId] = useState("");
  async function changeIdentity(action: "hold" | "recheck" | "recover") {
    if (!identity || note.trim().length < 3) {
      toast.error("Enter a review note first");
      return;
    }
    setBusy(true);
    try {
      await reviewIdentity({
        id: identity.id,
        action,
        note,
        ...(action === "recover" ? { accountId, workflowId } : {}),
      });
      toast.success(
        action === "hold"
          ? "Identity held for review. Publication is blocked."
          : "Provider recheck requested. Identity is not confirmed until the result returns.",
      );
    } catch (error) {
      toast.error(errorMessage(error, "Could not update identity review."));
    } finally {
      setBusy(false);
    }
  }
  const [reviewedRevision, setReviewedRevision] = useState<number | null>(null);
  useEffect(() => {
    if (open && state && reviewedRevision === null)
      setReviewedRevision(state.revision);
  }, [open, state, reviewedRevision]);
  const stale =
    !!state && reviewedRevision !== null && state.revision !== reviewedRevision;
  async function decide(approved: boolean) {
    if (
      !state ||
      stale ||
      reviewedRevision === null ||
      note.trim().length < 3
    ) {
      toast.error("Enter a review note first");
      return;
    }
    setBusy(true);
    try {
      if (approved) {
        const result = await approve({
          id,
          expectedRevision: reviewedRevision,
          note,
        });
        toast.success(
          result.live
            ? "Approved and live"
            : "Content approved. Other publication requirements remain.",
        );
      } else {
        await reject({ id, expectedRevision: reviewedRevision, note });
        toast.success("Revision rejected");
      }
      setOpen(false);
      setNote("");
    } catch (error) {
      toast.error(errorMessage(error, "Could not record review."));
    } finally {
      setBusy(false);
    }
  }
  const blocked = busy || !state || stale || reviewedRevision === null;
  return (
    <>
      <Button
        variant="secondary"
        onClick={(event) => {
          focus.current = event.currentTarget;
          setReviewedRevision(null);
          setOpen(true);
        }}
      >
        Review
      </Button>
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
        title="Review listing content"
        description={previewOnly
          ? "Check the current revision and leave a note for the property owner."
          : "Check this exact revision in the private preview. Approving content does not verify identity or grant paid access, and cannot publish a listing the owner hid."}
        className="ds-dialog--wide"
        finalFocus={focus}
      >
        <div className="ds-dialog-body ds-admin-list">
          <div className="ds-admin-actions">
            <a
              className="ds-button ds-button--secondary"
              href={`/listings/${id}`}
              target="_blank"
              rel="noreferrer"
            >
              <ArrowSquareOut size={14} /> Private preview
            </a>
            <a
              className="ds-button ds-button--ghost"
              href={`/dashboard/landlord/listings/${id}/location`}
              target="_blank"
              rel="noreferrer"
            >
              <MapPin size={14} /> Private address and map
            </a>
          </div>
          {!state ? (
            <p className="ds-caption">Loading this revision…</p>
          ) : (
            <div className="ds-admin-note">
              <PublicationStatus state={state} />
            </div>
          )}
          {!!videos?.length && (
            <section className="ds-admin-history">
              <h3>Video tour</h3>
              {videos.map((video) => (
                <VideoPlayer
                  key={video.playbackId}
                  playbackId={video.playbackId}
                  aspectRatio={video.aspectRatio}
                  title="Video tour under review"
                />
              ))}
            </section>
          )}
          {stale && (
            <p role="alert" className="ds-admin-alert">
              The content changed while this review was open. Close it, reopen
              the review and check the new revision.
            </p>
          )}
          <label className="ds-field">
            Review note
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={2000}
              disabled={busy}
              placeholder="What you checked. The owner sees this note."
            />
          </label>
          {identity && (
            <section className="ds-admin-history">
              <h3>
                Identity review{" "}
                <Status tone={identity.onHold ? "critical" : "neutral"}>
                  {identity.onHold
                    ? `${identity.status}, staff hold`
                    : identity.status}
                </Status>
              </h3>
              <p className="ds-caption">
                These controls use the review note above. Staff cannot mark an
                identity verified; confirmation comes from the provider.
              </p>
              <div className="ds-admin-actions">
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void changeIdentity("hold")}
                >
                  Hold identity
                </Button>
                {identity.hasProviderSession && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void changeIdentity("recheck")}
                  >
                    Request provider recheck
                  </Button>
                )}
              </div>
              {!identity.hasProviderSession && (
                <>
                  <p className="ds-caption">
                    For an interrupted start, find this reference in the
                    provider dashboard and enter its account and workflow
                    references. Never enter ID document details.
                  </p>
                  <label className="ds-field">
                    Provider account reference
                    <Input
                      maxLength={128}
                      value={accountId}
                      onChange={(event) => setAccountId(event.target.value)}
                    />
                  </label>
                  <label className="ds-field">
                    Provider workflow reference
                    <Input
                      maxLength={128}
                      value={workflowId}
                      onChange={(event) => setWorkflowId(event.target.value)}
                    />
                  </label>
                  <div className="ds-admin-actions">
                    <Button
                      variant="secondary"
                      disabled={busy || !accountId || !workflowId}
                      onClick={() => void changeIdentity("recover")}
                    >
                      Recover and recheck
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
        <footer className="ds-dialog-footer">
          <Button
            variant="secondary"
            disabled={blocked || note.trim().length < 3}
            onClick={() => void decide(false)}
          >
            Reject revision
          </Button>
          <Button
            disabled={blocked || note.trim().length < 3}
            onClick={() => void decide(true)}
          >
            Approve content
          </Button>
        </footer>
      </Modal>
    </>
  );
}
