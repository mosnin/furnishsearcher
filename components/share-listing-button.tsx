"use client";
import { useRef, useState } from "react";
import { ShareNetwork } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Modal } from "@/components/ui-system/primitives";
export function ShareListingButton({
  title,
  onShared,
}: {
  title: string;
  onShared: () => void;
}) {
  const [open, setOpen] = useState(false),
    [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  async function copy() {
    setBusy(true);
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url);
      onShared();
      toast.success("Link copied");
    } catch {
      toast.error("Select the link below and copy it using your browser.");
    } finally {
      setBusy(false);
    }
  }
  async function share() {
    setBusy(true);
    try {
      await navigator.share({ title, url });
      onShared();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        toast.error(
          "Sharing is unavailable. You can copy the listing link instead.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Share listing"
        className="w-property-round-action"
        onClick={() => {
          setUrl(window.location.href);
          setOpen(true);
        }}
      >
        <ShareNetwork size={18} aria-hidden />
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Share listing"
        className="w-property-text-dialog w-share-dialog"
        finalFocus={trigger}
      >
        <p className="w-property-muted">
          Anyone with this link can view the listing while it is public.
        </p>
        <label className="w-share-field" htmlFor="listing-share-link">
          <span>Listing link</span>
          <input
            id="listing-share-link"
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
        <div className="w-share-actions">
          {typeof navigator !== "undefined" && !!navigator.share && (
            <button
              type="button"
              className="w-property-pill"
              disabled={busy}
              onClick={() => void share()}
            >
              Share with an app
            </button>
          )}
          <button
            type="button"
            className="w-black-button"
            disabled={busy}
            onClick={() => void copy()}
          >
            Copy link
          </button>
        </div>
      </Modal>
    </>
  );
}
