"use client";
import { useState } from "react";
import Link from "next/link";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import "@/components/messaging.css";
import { Button, Modal } from "@/components/ui-system/primitives";
import { useAuthState } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";

const reasons = [
  "Misleading or fraudulent listing",
  "Discrimination",
  "Safety or privacy concern",
  "Harassment or abusive conduct",
  "Spam or suspicious message",
  "Other",
];
export function ReportDialog({
  listingId,
  messageId,
}: {
  listingId?: Id<"listings">;
  messageId?: Id<"messages">;
}) {
  const { isSignedIn } = useAuthState();
  const report = useMutation(api.support.report);
  const [reason, setReason] = useState(
    messageId ? "Spam or suspicious message" : reasons[0],
  );
  const [details, setDetails] = useState("");
  const [caseId, setCaseId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <>
      {messageId ? (
        <button
          type="button"
          className="ds-text-button"
          onClick={() => setOpen(true)}
        >
          Report
        </button>
      ) : (
        <Button variant="ghost" onClick={() => setOpen(true)}>
          Report this property
        </Button>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={messageId ? "Report a message" : "Report this property"}
        description="Reports are private to you and staff. Include what happened so staff can review it. Reporting does not block anyone."
      >
        <div className="ds-dialog-body ds-messaging-dialog">
          {!isSignedIn ? (
            <p>
              <Link href="/sign-in" className="ds-link">
                Sign in to report
              </Link>
              , or{" "}
              <Link href="/contact" className="ds-link">
                contact support
              </Link>
              .
            </p>
          ) : caseId ? (
            <div role="status" className="ds-form-stack">
              <p>Your report is saved. Reference: {caseId}</p>
              <Link href={`/dashboard/support/${caseId}`} className="ds-link">
                View your case and follow up
              </Link>
            </div>
          ) : (
            <form
              className="ds-form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                try {
                  setCaseId(
                    await report({
                      listingId,
                      messageId,
                      category: reason,
                      details,
                    }),
                  );
                } catch (err) {
                  setError(errorMessage(err, "Unable to save report."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="ds-field" htmlFor="report-reason">
                Reason
                <select
                  id="report-reason"
                  className="ds-native-select"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                >
                  {reasons.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label className="ds-field" htmlFor="report-details">
                What happened?
                <textarea
                  id="report-details"
                  className="ds-textarea"
                  required
                  minLength={10}
                  maxLength={5000}
                  rows={5}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                />
              </label>
              <p className="ds-caption">
                Do not include passwords, payment card details or identity
                documents.
              </p>
              {error && (
                <p role="alert" className="ds-form-error">
                  {error}
                </p>
              )}
              <div className="ds-dialog-actions">
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Submit report"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </>
  );
}
