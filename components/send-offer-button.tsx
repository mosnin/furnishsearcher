"use client";

import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { Tag } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  Button,
  CheckField,
  Input,
  Modal,
} from "@/components/ui-system/primitives";
import { errorMessage } from "@/lib/errors";
import {
  DAY,
  OFFER_TTL,
  formatCents,
  offerStartDates,
  stayEstimate,
} from "@/lib/stays";
import styles from "./booking.module.css";

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const parseDay = (value: string) => {
  const ms = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : NaN;
};

export type SendOfferDefaults = {
  moveIn?: number;
  moveOut?: number;
  occupants?: number;
  pets?: boolean;
  /** Current listing rate, used as the starting value. */
  monthlyRateCents?: number | null;
  /** An open request from this traveler that the offer answers. */
  replacesInquiryId?: Id<"bookingInquiries">;
};

/**
 * Owner special offer (area B; mounted by area C in conversation-details.tsx).
 * Opens a dialog to propose dates and a monthly rate to the traveler of this
 * conversation. Only render it for the owner of the conversation's rental.
 */
export function SendOfferButton({
  conversationId,
  travelerName,
  defaults = {},
  variant = "secondary",
  onSent,
}: {
  conversationId: Id<"conversations">;
  travelerName?: string;
  defaults?: SendOfferDefaults;
  variant?: "primary" | "secondary";
  onSent?: (id: Id<"bookingInquiries">) => void;
}) {
  const today = Math.floor(Date.now() / DAY) * DAY;
  const start = offerStartDates(defaults, today);
  const [open, setOpen] = useState(false);
  const [moveIn, setMoveIn] = useState(iso(start.moveIn));
  const [moveOut, setMoveOut] = useState(iso(start.moveOut));
  const [occupants, setOccupants] = useState(String(defaults.occupants ?? 1));
  const [pets, setPets] = useState(defaults.pets ?? false);
  const [rate, setRate] = useState(
    defaults.monthlyRateCents ? String(defaults.monthlyRateCents / 100) : "",
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reference = useRef<string | null>(null);
  // Defaults can arrive after mount (the thread's stay request loads
  // separately). Until the owner edits the form, opening it starts from the
  // latest defaults.
  const edited = useRef(false);
  function openDialog() {
    if (!edited.current) {
      const next = offerStartDates(defaults, today);
      setMoveIn(iso(next.moveIn));
      setMoveOut(iso(next.moveOut));
      setOccupants(String(defaults.occupants ?? 1));
      setPets(defaults.pets ?? false);
      setRate(
        defaults.monthlyRateCents
          ? String(defaults.monthlyRateCents / 100)
          : "",
      );
    }
    setOpen(true);
  }
  const send = useMutation(api.inquiries.sendOffer);

  const changed = () => {
    edited.current = true;
    reference.current = null;
    setError("");
  };
  const rateCents = Math.round(Number(rate) * 100);
  const estimate = stayEstimate({
    monthlyRateCents: rateCents,
    moveIn: parseDay(moveIn),
    moveOut: parseDay(moveOut),
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      reference.current ??= crypto.randomUUID();
      const id = await send({
        conversationId,
        moveIn: parseDay(moveIn),
        moveOut: parseDay(moveOut),
        occupants: Number(occupants),
        pets,
        monthlyRateCents: rateCents,
        message,
        clientRequestId: reference.current,
        ...(defaults.replacesInquiryId
          ? { replacesInquiryId: defaults.replacesInquiryId }
          : {}),
      });
      reference.current = null;
      edited.current = false;
      setMessage("");
      setOpen(false);
      toast.success("Special offer sent");
      onSent?.(id);
    } catch (e) {
      setError(errorMessage(e, "Could not send the offer."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant={variant} onClick={openDialog}>
        <Tag size={14} />
        Send special offer
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Send a special offer"
        description={`Offer ${travelerName ?? "this traveler"} dates and a monthly rate. It expires in ${OFFER_TTL / DAY} days if they don’t answer.`}
      >
        <form onSubmit={submit}>
          <div className="ds-dialog-body">
            <div className={styles.fields}>
              <div className={styles.grid2}>
                <label className="ds-field">
                  <span>Move-in</span>
                  <Input
                    type="date"
                    required
                    min={iso(today)}
                    value={moveIn}
                    onChange={(e) => {
                      setMoveIn(e.target.value);
                      changed();
                    }}
                  />
                </label>
                <label className="ds-field">
                  <span>Checkout</span>
                  <Input
                    type="date"
                    required
                    min={moveIn}
                    value={moveOut}
                    onChange={(e) => {
                      setMoveOut(e.target.value);
                      changed();
                    }}
                  />
                </label>
                <label className="ds-field">
                  <span>Monthly rate (USD)</span>
                  <Input
                    inputMode="decimal"
                    required
                    placeholder="2400"
                    value={rate}
                    onChange={(e) => {
                      setRate(e.target.value.replace(/[^0-9.]/g, ""));
                      changed();
                    }}
                  />
                </label>
                <label className="ds-field">
                  <span>Occupants</span>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={occupants}
                    onChange={(e) => {
                      setOccupants(e.target.value);
                      changed();
                    }}
                  />
                </label>
              </div>
              <CheckField
                checked={pets}
                onCheckedChange={(value) => {
                  setPets(value);
                  changed();
                }}
              >
                Traveling with pets
              </CheckField>
              <label className="ds-field">
                <span>Message (optional)</span>
                <textarea
                  className="ds-input ds-textarea"
                  maxLength={2000}
                  value={message}
                  placeholder="Explain the offer, for example a lower rate for a longer stay."
                  onChange={(e) => {
                    setMessage(e.target.value);
                    changed();
                  }}
                />
              </label>
              <p className={styles.policyNote}>
                {estimate
                  ? `${estimate.days} nights · about ${formatCents(estimate.rentCents)} in rent before fees. `
                  : ""}
                Accepting confirms the stay and reserves these dates on your
                calendar. Payment is arranged directly with the traveler.
              </p>
              {error && (
                <p role="alert" className={styles.error}>
                  {error}
                </p>
              )}
            </div>
          </div>
          <footer className="ds-dialog-footer">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy || !rate}>
              {busy ? "Sending…" : "Send offer"}
            </Button>
          </footer>
        </form>
      </Modal>
    </>
  );
}
