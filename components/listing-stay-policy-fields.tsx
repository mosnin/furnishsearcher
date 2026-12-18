"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, SelectField } from "@/components/ui-system/primitives";
import { errorMessage } from "@/lib/errors";
import {
  CANCELLATION_POLICIES,
  CANCELLATION_POLICY_NOTE,
  CHECK_IN_MAX,
  type CancellationPolicy,
} from "@/lib/listing-details";
import styles from "./booking.module.css";

const NONE = "none";
const options = [
  { value: NONE, label: "Not stated" },
  ...(Object.keys(CANCELLATION_POLICIES) as CancellationPolicy[]).map(
    (value) => ({ value, label: CANCELLATION_POLICIES[value].label }),
  ),
];

/**
 * Stay policy for a listing (area B; mounted by area G in the listing editor).
 * Saves on its own through `bookings.setStayPolicy`, so a change to check-in
 * instructions never sends the listing back to staff review. Without a
 * `listingId` (a listing not saved yet) it explains that the fields open after
 * the first save.
 */
export function ListingStayPolicyFields({
  listingId,
}: {
  listingId?: Id<"listings">;
}) {
  const stored = useQuery(
    api.bookings.stayPolicy,
    listingId ? { listingId } : "skip",
  );
  const save = useMutation(api.bookings.setStayPolicy);
  const [policy, setPolicy] = useState<string>(NONE);
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!stored) return;
    setPolicy(stored.cancellationPolicy ?? NONE);
    setInstructions(stored.checkInInstructions);
  }, [stored]);

  const dirty =
    !!stored &&
    (policy !== (stored.cancellationPolicy ?? NONE) ||
      instructions.trim() !== stored.checkInInstructions);

  async function submit() {
    if (!listingId) return;
    setBusy(true);
    setError("");
    try {
      await save({
        listingId,
        checkInInstructions: instructions,
        cancellationPolicy:
          policy === NONE ? null : (policy as CancellationPolicy),
      });
      toast.success("Stay policy saved");
    } catch (e) {
      setError(errorMessage(e, "Could not save the stay policy."));
    } finally {
      setBusy(false);
    }
  }

  const chosen =
    policy === NONE
      ? null
      : CANCELLATION_POLICIES[policy as CancellationPolicy];
  return (
    <section className={styles.fields} aria-labelledby="stay-policy-heading">
      <div>
        <h3 id="stay-policy-heading" className={styles.sectionTitle}>
          Cancellation and check-in
        </h3>
        <p className={styles.policyNote}>
          Travelers see your cancellation policy before they request a stay.
          Check-in instructions stay private until you confirm a stay. Saving
          these does not send the listing back to review.
        </p>
      </div>
      {!listingId ? (
        <p className={styles.policyNote}>
          Save the listing first, then add its cancellation policy and check-in
          instructions here.
        </p>
      ) : stored === undefined ? (
        <p role="status" className={styles.policyNote}>
          Loading stay policy…
        </p>
      ) : (
        <>
          <SelectField
            label="Cancellation policy"
            value={policy}
            onValueChange={(value) => {
              setPolicy(value || NONE);
              setError("");
            }}
            options={options}
          />
          <p className={styles.policyNote}>
            {chosen ? `${chosen.summary} ` : ""}
            {CANCELLATION_POLICY_NOTE}
          </p>
          <label className="ds-field">
            <span>Check-in instructions</span>
            <textarea
              className="ds-input ds-textarea"
              maxLength={CHECK_IN_MAX}
              value={instructions}
              placeholder="Entry, keys or lockbox, parking, Wi-Fi and who to call on arrival."
              onChange={(e) => {
                setInstructions(e.target.value);
                setError("");
              }}
            />
            <span className={styles.counter}>
              {instructions.length.toLocaleString("en-US")} /{" "}
              {CHECK_IN_MAX.toLocaleString("en-US")}
            </span>
          </label>
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <Button
              variant="primary"
              disabled={busy || !dirty}
              onClick={submit}
            >
              {busy ? "Saving…" : "Save stay policy"}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
