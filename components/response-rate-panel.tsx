"use client";
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, Modal, Widget } from "@/components/ui-system/primitives";
import { errorMessage } from "@/lib/errors";
import styles from "./response-rate-panel.module.css";
export function ResponseRatePanel({
  listingId,
  refreshKey,
}: {
  listingId: Id<"listings"> | null;
  refreshKey?: string;
}) {
  const report = useQuery(
    api.responsiveness.report,
    listingId ? { listingId, refreshKey } : "skip",
  );
  const reset = useMutation(api.responsiveness.reset);
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  async function confirmReset() {
    if (!listingId) return;
    setBusy(true);
    try {
      await reset({ listingId, confirmAllRentalSpaces: true });
      setOpen(false);
      toast.success("Response rates reset for all your rental spaces.");
    } catch (e) {
      toast.error(errorMessage(e, "Could not reset response rates."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Widget title="Response rate">
      <div className={`ds-widget-body ${styles.body}`}>
        {!listingId ? (
          <p className={styles.note}>
            Select a property or unit to see its private response rate and
            public response time.
          </p>
        ) : !report ? (
          <p role="status" className={styles.note}>
            Loading response history…
          </p>
        ) : (
          <>
            <p className={styles.rate}>
              {report.percent === null
                ? report.grade
                : `${report.percent.toFixed(1)}% · ${report.grade}`}
            </p>
            {report.ready ? (
              <>
                <p>
                  {report.onTime} of {report.received} first traveler
                  conversations answered within 24 hours.{" "}
                  {report.basis === "last_three" && report.received > 0
                    ? "No new qualifying conversations in the last 90 days; using the last three since your reset, if any."
                    : "Based on new conversations in the last 90 days."}
                </p>
                <p className={styles.note}>
                  Only your first in-app reply counts. Housing requests,
                  owner-started conversations, email/phone replies and booking
                  status changes do not count. An unanswered conversation is
                  included even while its 24-hour window is open, so this rate
                  can change.
                </p>
                <p>
                  Public response time:{" "}
                  {report.typical ?? "Not enough measured reply history"}.{" "}
                  {report.typical
                    ? "The median response band of measured replies to conversations started in the last 90 days."
                    : "No response-time promise is shown to travelers."}{" "}
                  Your percentage is private.
                </p>
                {report.hasUnmeasuredHistory && (
                  <p className={styles.note}>
                    Some older conversations lack a known first-message source
                    and are unmeasured.
                  </p>
                )}
                {report.resetAt !== null && (
                  <p className={styles.note}>
                    One-time account reset used{" "}
                    {new Date(report.resetAt).toISOString().slice(0, 10)}.
                    Earlier messages remain in your inbox; public response-time
                    history is unchanged.
                  </p>
                )}
              </>
            ) : (
              <p className={styles.note}>
                Adopting native conversation history. Rates and public
                response-time labels remain unavailable until it finishes.
              </p>
            )}
            <div className={styles.actions}>
              {report.ready && report.canReset && (
                <Button variant="secondary" onClick={() => setOpen(true)}>
                  Reset my response rates
                </Button>
              )}
              <Link className="ds-link" href="/dashboard/messages">
                Open messages
              </Link>
            </div>
          </>
        )}
      </div>
      <Modal
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
        title="Reset rates for all rental spaces?"
        description="This one-time account reset cannot be undone. Every current rental space starts fresh; only conversations started after this reset affect its response rate. Existing messages and public response-time history are retained."
      >
        <footer className="ds-dialog-footer">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => setOpen(false)}
            autoFocus
          >
            Keep my rates
          </Button>
          <Button disabled={busy} onClick={confirmReset}>
            {busy ? "Resetting…" : "Use my one-time reset"}
          </Button>
        </footer>
      </Modal>
    </Widget>
  );
}
export function ListingResponseTime({
  listingId,
}: {
  listingId: Id<"listings">;
}) {
  const time = useQuery(api.responsiveness.publicTime, { listingId });
  // Styled by its parent, `.w-property-owner > div > p` (property.css).
  return time ? <p>{time.label}</p> : null;
}
