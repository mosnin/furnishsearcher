"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  Button,
  CheckField,
  Input,
  Modal,
  SelectField,
  Status,
  Widget,
} from "@/components/ui-system/primitives";
import "@/components/admin/admin.css";
import { ReviewForm } from "./review-form";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
export function ReviewEmailRequests({
  enabled,
  reviewerId,
  initialId,
}: {
  enabled: boolean;
  reviewerId?: Id<"users">;
  initialId?: string | null;
}) {
  const [reference, setReference] = useState(""),
    [email, setEmail] = useState(""),
    [agreed, setAgreed] = useState(false),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<string | null>(initialId ?? null),
    [open, setOpen] = useState(false);
  useEffect(() => {
    setSelected(initialId ?? null);
    setOpen(false);
  }, [initialId]);
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const properties = usePaginatedQuery(
      api.reviewInvitations.properties,
      enabled ? {} : "skip",
      { initialNumItems: 10 },
    ),
    sent = usePaginatedQuery(
      api.reviewInvitations.list,
      enabled ? { direction: "sent" } : "skip",
      { initialNumItems: 10 },
    ),
    received = usePaginatedQuery(
      api.reviewInvitations.list,
      enabled ? { direction: "received" } : "skip",
      { initialNumItems: 10 },
    ),
    context = useQuery(
      api.reviewInvitations.context,
      enabled && selected ? { id: selected } : "skip",
    ),
    request = useMutation(api.reviewInvitations.request),
    close = useMutation(api.reviewInvitations.close),
    retry = useMutation(api.reviewInvitations.retry);
  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e, "Could not update review request."));
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const key = JSON.stringify([
        reference.trim(),
        email.trim().toLowerCase(),
      ]);
      if (attempt.current?.key !== key)
        attempt.current = { key, id: crypto.randomUUID() };
      const result = await request({
        propertyReference: reference,
        email,
        agreed,
        requestId: attempt.current!.id,
      });
      if (result.status === "unavailable")
        toast.error(
          "Request unavailable. Check the property and the account email. No email was sent.",
        );
      else if (result.status === "limited")
        toast.error(
          "You reached today's limit for review requests. Try again tomorrow.",
        );
      else {
        toast.success(
          result.status === "existing"
            ? "You already asked this account. The request is listed below."
            : "Request sent. Its email status is listed below.",
        );
        setAgreed(false);
      }
    } catch (e) {
      toast.error(errorMessage(e, "Could not request review."));
    } finally {
      setBusy(false);
    }
  }
  const owned = properties.results.some(
    (p) => (p.publicId ?? p.id) === reference,
  );
  return (
    <>
      <Widget
        title="Ask for a review by email"
        description="Ask a past traveler for a property review, or the owner of a place you stayed in for a traveler review. No app booking is needed, and every review still goes through moderation."
      >
        <form onSubmit={submit} className="ds-admin-section ds-workshop-form">
          {properties.results.length > 0 && (
            <SelectField
              label="Your properties"
              value={owned ? reference : ""}
              onValueChange={setReference}
              options={[
                { value: "", label: "Another property" },
                ...properties.results.map((p) => ({
                  value: p.publicId ?? p.id,
                  label: `${p.publicId ?? "Property"} · ${p.title}`,
                })),
              ]}
            />
          )}
          {properties.status === "CanLoadMore" && (
            <Button variant="ghost" onClick={() => properties.loadMore(10)}>
              More properties
            </Button>
          )}
          <label className="ds-field">
            Property number or listing ID
            <Input
              required
              maxLength={100}
              placeholder="FS-…"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          <label className="ds-field">
            Their account email
            <Input
              required
              type="email"
              autoComplete="off"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <small className="ds-caption">
              Must match the verified sign-in email of an existing account.
            </small>
          </label>
          <CheckField checked={agreed} onCheckedChange={setAgreed}>
            I am asking for an honest review of a stay that happened, with no
            reward. The account can see this request and may get it by email.
          </CheckField>
          <Button
            type="submit"
            disabled={
              !enabled || busy || !agreed || !reference.trim() || !email.trim()
            }
          >
            {busy ? "Sending…" : "Send request"}
          </Button>
        </form>
      </Widget>
      {(sent.results.length > 0 || received.results.length > 0) && (
        <Widget title="Email review requests">
          {sent.results.length > 0 && (
            <div className="ds-table-wrap">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Sent to</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sent.results.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <strong>{r.email}</strong>
                        <small>Property {r.propertyReference}</small>
                      </td>
                      <td>
                        <Status tone={r.submitted ? "positive" : "neutral"}>
                          {r.submitted
                            ? "Review sent for moderation"
                            : r.state !== "active"
                              ? stateLabel(r.state)
                              : r.expiresAt <= Date.now()
                                ? "Expired"
                                : r.available
                                  ? "Waiting for a review"
                                  : "Unavailable"}
                        </Status>
                        <small>{emailLabel(r.emailStatus)}</small>
                      </td>
                      <td>
                        <div className="ds-row-actions">
                          {r.available &&
                            ["failed", "unconfigured", "suppressed"].includes(
                              r.emailStatus,
                            ) && (
                              <Button
                                variant="secondary"
                                disabled={busy}
                                onClick={() =>
                                  run(
                                    () => retry({ id: r.id }),
                                    "Email retry requested",
                                  )
                                }
                              >
                                Retry email
                              </Button>
                            )}
                          {r.state === "active" && !r.submitted && (
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                run(
                                  () => close({ id: r.id }),
                                  "Request withdrawn. Emails already delivered and reviews already sent stay.",
                                )
                              }
                            >
                              Withdraw
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {sent.status === "CanLoadMore" && (
            <footer className="ds-directory-foot">
              <span />
              <Button variant="secondary" onClick={() => sent.loadMore(10)}>
                More sent requests
              </Button>
            </footer>
          )}
          {received.results.length > 0 && (
            <div className="ds-task-list">
              {received.results.map((r) => (
                <article className="ds-task-row" key={r.id}>
                  <div>
                    <h3>Property {r.propertyReference}</h3>
                    <p>
                      {r.submitted
                        ? "You sent a review"
                        : r.state !== "active"
                          ? stateLabel(r.state)
                          : r.available
                            ? "You were asked for a review"
                            : "Unavailable or expired"}
                    </p>
                  </div>
                  {r.available && (
                    <div className="ds-row-actions">
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          run(() => close({ id: r.id }), "Request declined")
                        }
                      >
                        Decline
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          setOpen(false);
                          setSelected(r.id);
                        }}
                      >
                        Open
                      </Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
          {received.status === "CanLoadMore" && (
            <footer className="ds-directory-foot">
              <span />
              <Button variant="secondary" onClick={() => received.loadMore(10)}>
                More received requests
              </Button>
            </footer>
          )}
        </Widget>
      )}
      <Modal
        open={!!selected}
        onOpenChange={(next) => {
          if (!next) {
            setOpen(false);
            setSelected(null);
          }
        }}
        title="Review request"
      >
        <div className="ds-dialog-body ds-admin-list">
          {context === undefined ? (
            <p className="ds-caption" role="status">
              Loading the request…
            </p>
          ) : context === null ? (
            <p className="ds-caption">
              This request is unavailable, expired or already completed. Sign in
              with the invited account, or contact the person who asked.
            </p>
          ) : (
            <>
              <p>
                {context.requesterName} asked for an honest{" "}
                {context.kind === "property" ? "property" : "traveler"} review
                of {context.title}.
              </p>
              <p className="ds-caption">
                Only continue if you took part in the stay yourself. This
                request does not confirm the stay or share private account
                details.
              </p>
            </>
          )}
        </div>
        <footer className="ds-dialog-footer">
          <Button
            variant="secondary"
            onClick={() => {
              setOpen(false);
              setSelected(null);
            }}
          >
            Close
          </Button>
          {context && reviewerId && (
            <Button onClick={() => setOpen(true)}>Write the review</Button>
          )}
        </footer>
      </Modal>
      {open && context && reviewerId && (
        <ReviewForm
          listingId={context.listingId}
          landlordId={context.landlordId}
          landlordName={context.title}
          reviewerId={reviewerId}
          subjectId={context.subjectId}
          kind={context.kind}
          invitationId={context.id}
          isOpen
          onClose={() => {
            setOpen(false);
            setSelected(null);
          }}
        />
      )}
    </>
  );
}

const stateLabel = (state: string) =>
  ({
    closed: "Withdrawn",
    declined: "Declined",
    expired: "Expired",
    revoked: "Withdrawn",
  })[state] ?? state.charAt(0).toUpperCase() + state.slice(1);
const emailLabel = (status: string) =>
  ({
    pending: "Email sending",
    sent: "Email delivered to provider",
    failed: "Email failed",
    unconfigured: "Email not set up",
    suppressed: "Email not sent",
  })[status] ?? `Email ${status}`;
