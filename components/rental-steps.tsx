"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { usePaginatedQuery, useMutation } from "convex/react";
import { ArrowSquareOut } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { RENTAL_TOOLS, type RentalTool } from "@/lib/rental-tools";
import { errorMessage } from "@/lib/errors";
import {
  Button,
  SelectField,
  Status,
  Widget,
} from "@/components/ui-system/primitives";
import styles from "./booking.module.css";

const stepStatus = {
  requested: { label: "Awaiting traveler", tone: "caution" },
  received: { label: "Traveler received", tone: "neutral" },
  owner_reported_complete: {
    label: "Owner reports complete",
    tone: "positive",
  },
  cancelled: { label: "Cancelled", tone: "neutral" },
} as const;

export function RentalSteps({
  inquiryId,
  owner,
  canRequest,
}: {
  inquiryId: Id<"bookingInquiries">;
  owner: boolean;
  canRequest: boolean;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
      api.rentalTools.list,
      { inquiryId },
      { initialNumItems: 10 },
    ),
    request = useMutation(api.rentalTools.request),
    update = useMutation(api.rentalTools.update);
  const [kind, setKind] = useState<RentalTool>("screening"),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    reference = useRef<string | null>(null);
  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e, "Could not update rental step."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Widget
      title="Rental setup"
      description="Screening, documents and rent setup. Providers run the actual orders and payments; these updates do not verify a report, lease or payment."
      action={
        <Link
          className="ds-button ds-button--secondary"
          href={`/dashboard/inquiries/${inquiryId}/documents`}
        >
          Documents
        </Link>
      }
    >
      {results.length > 0 && (
        <div className="ds-task-list">
          {results.map((row) => {
            const tool = RENTAL_TOOLS[row.kind],
              open = ["requested", "received"].includes(row.status),
              state = stepStatus[row.status as keyof typeof stepStatus];
            return (
              <article className="ds-task-row" key={row._id}>
                <div>
                  {state && <Status tone={state.tone}>{state.label}</Status>}
                  <h3>
                    {tool.title} · {tool.provider}
                  </h3>
                  <p className={styles.quote}>{row.note}</p>
                  <p>{owner ? tool.description : tool.tenant}</p>
                  <div className={styles.actions}>
                    <a
                      className="ds-link"
                      href={tool.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open {tool.provider} <ArrowSquareOut size={12} />
                    </a>
                    {!owner && row.status === "requested" && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () => update({ id: row._id, status: "received" }),
                            "Instructions acknowledged",
                          )
                        }
                      >
                        Acknowledge instructions
                      </Button>
                    )}
                    {owner && open && (
                      <>
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () =>
                                update({
                                  id: row._id,
                                  status: "owner_reported_complete",
                                }),
                              "Progress saved. Check the provider for its actual result.",
                            )
                          }
                        >
                          Mark completed outside Getaway
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () =>
                                update({ id: row._id, status: "cancelled" }),
                              "Instruction cancelled",
                            )
                          }
                        >
                          Cancel instruction
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <div className={styles.body}>
        {results.length === 0 && status !== "LoadingFirstPage" && (
          <p className={styles.muted}>
            {owner
              ? "No setup steps yet. Send the traveler instructions for screening, a lease or rent setup when you’re ready."
              : "The owner hasn’t asked for any setup steps yet."}
          </p>
        )}
        {owner && canRequest && (
          <details className={styles.disclosure}>
            <summary className="ds-link">Send a setup step</summary>
            <div className={styles.fields}>
              <SelectField
                label="Step"
                value={kind}
                onValueChange={(value) => {
                  setKind(value as RentalTool);
                  reference.current = null;
                }}
                options={Object.entries(RENTAL_TOOLS).map(([key, value]) => ({
                  value: key,
                  label: value.title,
                }))}
              />
              <p className={styles.policyNote}>
                {RENTAL_TOOLS[kind].description}
              </p>
              <label className="ds-field">
                <span>Instructions for the traveler</span>
                <textarea
                  className="ds-input ds-textarea"
                  maxLength={1500}
                  minLength={10}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    reference.current = null;
                  }}
                  placeholder="Explain the next step and how you’ll send the provider invitation. Keep identity and payment details in the provider account."
                />
              </label>
              <div className={styles.actions}>
                <Button
                  variant="primary"
                  disabled={busy || note.trim().length < 10}
                  onClick={() =>
                    run(async () => {
                      reference.current ??= crypto.randomUUID();
                      await request({
                        inquiryId,
                        kind,
                        note,
                        requestId: reference.current,
                      });
                      setNote("");
                      reference.current = null;
                    }, "Instructions sent")
                  }
                >
                  Send instructions
                </Button>
                <Link className="ds-link" href="/dashboard/rental-tools">
                  Provider resources
                </Link>
              </div>
            </div>
          </details>
        )}
        {status === "CanLoadMore" && (
          <div>
            <Button variant="secondary" onClick={() => loadMore(10)}>
              More setup history
            </Button>
          </div>
        )}
      </div>
    </Widget>
  );
}
