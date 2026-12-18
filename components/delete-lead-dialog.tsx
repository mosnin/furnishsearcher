"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import "@/components/messaging.css";
import { Button, Modal } from "@/components/ui-system/primitives";
import { errorMessage } from "@/lib/errors";

export function DeleteLeadDialog({
  deliveryId,
  traveler,
  location,
  disabled,
}: {
  deliveryId: Id<"housingRequestDeliveries">;
  traveler: string;
  location: string;
  disabled: boolean;
}) {
  const remove = useMutation(api.housingRequests.deleteLead);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await remove({ deliveryId });
      setOpen(false);
      toast.success("Lead deleted");
    } catch (e) {
      setError(
        errorMessage(e, "Unable to delete this lead. Please try again."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        variant="ghost"
        className="ds-danger-text"
        disabled={disabled || busy}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        Delete lead
      </Button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
        title="Delete this tenant lead?"
        description={`Permanently remove ${traveler}’s ${location} lead from your tenant requests. You cannot restore it. Stay requests and existing conversations stay in Messages. The traveler’s request remains available to other owners. Emails already sent or in progress cannot be recalled.`}
      >
        <div className="ds-dialog-body ds-messaging-dialog">
          {error && (
            <p role="alert" className="ds-form-error">
              {error}
            </p>
          )}
          <div className="ds-dialog-actions">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Keep lead
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void confirm()}
            >
              {busy ? "Deleting…" : "Permanently delete lead"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
