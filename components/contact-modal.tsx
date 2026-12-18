"use client";

import { useState, useRef } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import "@/components/messaging.css";
import Link from "next/link";
import { Modal } from "@/components/ui-system/primitives";
import { SuccessCheck } from "@/components/public-experience/motion";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";

const MAX_CHARS = 1000;

interface ContactModalProps {
  listingId: Id<"listings">;
  landlordId: Id<"users">;
  landlordName: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ContactModal({
  listingId,
  landlordId,
  landlordName,
  isOpen,
  onClose,
}: ContactModalProps) {
  const { user: authUser } = useAuthState();
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const reference = useRef<{ payload: string; id: string } | null>(null);

  // The signed-in app account (or undefined while loading)
  const convexUser = useCurrentAccount();

  const sendMessage = useMutation(api.messages.sendMessage);

  const charsRemaining = MAX_CHARS - message.length;
  const canSend =
    message.trim().length > 0 &&
    message.length <= MAX_CHARS &&
    !sending &&
    convexUser != null;

  const handleSend = async () => {
    if (!canSend || !convexUser || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError(null);
    try {
      const fields = {
        senderId: convexUser._id,
        receiverId: landlordId,
        listingId,
        content: message.trim(),
      };
      const payload = JSON.stringify(fields);
      if (reference.current?.payload !== payload)
        reference.current = { payload, id: crypto.randomUUID() };
      await sendMessage({ ...fields, clientRequestId: reference.current.id });
      setSent(true);
    } catch (err) {
      setError(
        errorMessage(err, "Failed to send message. Please try again."),
      );
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const handleClose = () => {
    if (inFlight.current) return;
    onClose();
    setMessage("");
    setSent(false);
    setError(null);
    reference.current = null;
  };

  return (
    <Modal
      open={isOpen}
      onOpenChange={(open) => !open && handleClose()}
      className="w-auth-dialog w-contact-dialog"
      title={sent ? "Message sent" : `Message ${landlordName}`}
      description={
        sent
          ? undefined
          : "Introduce yourself: when you plan to move, how long you will stay and who is coming with you."
      }
    >
      {sent ? (
        <div className="w-contact-sent" role="status">
          <SuccessCheck label="Message sent" />
          <p>
            Your message is in your inbox, and replies from {landlordName} will
            appear there too.
          </p>
          <div className="w-contact-actions">
            <button
              type="button"
              className="w-contact-secondary"
              onClick={handleClose}
            >
              Done
            </button>
            <Link className="w-black-button" href="/dashboard/messages">
              Open messages
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSend();
          }}
        >
          <label className="sr-only" htmlFor="contact-message">
            Your message
          </label>
          <textarea
            id="contact-message"
            className="w-contact-field"
            placeholder="Hi, I start a 13-week contract nearby in January and would like to stay from…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={6}
            maxLength={MAX_CHARS}
            disabled={sending}
          />
          <p className="w-contact-count" aria-live="polite">
            {charsRemaining.toLocaleString("en-US")} characters left
          </p>
          {error && (
            <p className="w-contact-note" data-tone="critical" role="alert">
              {error}
            </p>
          )}
          {convexUser === null && (
            <p className="w-contact-note">
              Your account is still being set up. Refresh the page and try
              again.
            </p>
          )}
          <div className="w-contact-actions">
            <button
              type="button"
              className="w-contact-secondary"
              onClick={handleClose}
              disabled={sending}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-black-button"
              disabled={!canSend}
            >
              {sending ? "Sending…" : "Send message"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
