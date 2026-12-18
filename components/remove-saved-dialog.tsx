"use client";
import { Button, Modal } from "@/components/ui-system/primitives";

/** Confirms removing a rental from the traveler's saved list (wishlist). */
export function RemoveSavedDialog({
  open,
  onOpenChange,
  onConfirm,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      title="Remove this saved rental?"
      description="It leaves your saved rentals. You can save it again from search or the listing page."
    >
      <footer className="ds-dialog-footer">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => onOpenChange(false)}
        >
          Keep saved
        </Button>
        <Button variant="danger" disabled={busy} onClick={onConfirm}>
          {busy ? "Removing…" : "Remove"}
        </Button>
      </footer>
    </Modal>
  );
}
