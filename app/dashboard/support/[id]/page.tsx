"use client";
import { use, useState } from "react";
import Link from "next/link";
import {
  useQuery,
  useMutation,
  usePaginatedQuery,
  useConvexAuth,
} from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import {
  PageHeader,
  Panel,
  Widget,
  Button,
  ActionLink,
  SelectField,
  CheckField,
  Empty,
  Status,
} from "@/components/ui-system/primitives";
import {
  CaseState,
  Textarea,
  caseKinds,
  formatDateTime,
  subjectLabel,
} from "@/components/admin/admin-ui";
import { errorMessage } from "@/lib/errors";

type CaseStatus = "open" | "reviewing" | "resolved" | "dismissed";
type Action = "none" | "hold" | "release";
const statusOptions = [
  { value: "open", label: "Open" },
  { value: "reviewing", label: "In review" },
  { value: "resolved", label: "Resolved" },
  { value: "dismissed", label: "Closed" },
];
const reviewParts: Record<string, string> = {
  open: "Set to open",
  reviewing: "Set to in review",
  resolved: "Resolved",
  dismissed: "Closed",
  reopened: "Reopened by requester",
  listing_hold: "listing held",
  listing_release: "listing hold released",
  contact_hold: "contact disabled",
  contact_release: "contact restriction released",
};
/** Review actions are stored as "status[:listing_x][:contact_y]". */
const reviewAction = (action: string) =>
  action
    .split(":")
    .map((part) => reviewParts[part] ?? part)
    .join(", ");
const emailLabels: Record<string, string> = {
  pending: "Sending",
  sent: "Sent",
  failed: "Failed",
  unconfigured: "Email not set up",
};

const replyEmail: Record<string, string> = {
  pending: "Sending email",
  sent: "Emailed",
  failed: "Email failed",
  unconfigured: "Email not set up",
};

function History({ id }: { id: Id<"supportCases"> }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.support.audit,
    { id },
    { initialNumItems: 20 },
  );
  if (status === "LoadingFirstPage") return null;
  return (
    <div className="ds-admin-history">
      <h3>Review history</h3>
      {!results.length ? (
        <p className="ds-caption">No review actions yet.</p>
      ) : (
        results.map((a) => (
          <div key={a._id}>
            <p className="ds-admin-meta">
              <strong>{reviewAction(a.action)}</strong>
              <span>{formatDateTime(a.createdAt)}</span>
            </p>
            <p className="ds-admin-quote">{a.note}</p>
          </div>
        ))
      )}
      {status === "CanLoadMore" && (
        <Button variant="secondary" onClick={() => loadMore(20)}>
          Older actions
        </Button>
      )}
    </div>
  );
}

export default function CasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: raw } = use(params);
  const id = raw as Id<"supportCases">;
  const { isAuthenticated } = useConvexAuth();
  const ticket = useQuery(api.support.get, isAuthenticated ? { id } : "skip");
  const { results, status, loadMore } = usePaginatedQuery(
    api.support.replies,
    isAuthenticated ? { id } : "skip",
    { initialNumItems: 20 },
  );
  const reply = useMutation(api.support.reply),
    review = useMutation(api.support.review),
    retry = useMutation(api.support.retryEmail);
  const [body, setBody] = useState(""),
    [internal, setInternal] = useState(false),
    [busy, setBusy] = useState(false);
  const [nextStatus, setNextStatus] = useState<CaseStatus>("reviewing");
  const [note, setNote] = useState(""),
    [listingAction, setListingAction] = useState<Action>("none"),
    [contactAction, setContactAction] = useState<Action>("none"),
    [contactRevision, setContactRevision] = useState<number | null>(null);

  async function perform(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save. Try again."));
    } finally {
      setBusy(false);
    }
  }

  if (ticket === undefined)
    return (
      <div className="ds-page">
        <Empty title="Loading case…" />
      </div>
    );
  const back = ticket.isStaff
    ? "/dashboard/admin/support"
    : "/dashboard/support";
  return (
    <div className="ds-page">
      <PageHeader
        eyebrow={caseKinds[ticket.kind] ?? "Support case"}
        title={subjectLabel(ticket.subject)}
        description={`Reference ${id}`}
        action={<ActionLink href={back}>Back to cases</ActionLink>}
      />
      <div className="ds-home-grid">
        <Widget
          title={ticket.name}
          description={ticket.category ?? undefined}
          action={<CaseState status={ticket.status} />}
          className={ticket.isStaff ? undefined : "ds-full"}
        >
          <div className="ds-admin-card">
            <p className="ds-admin-quote">{ticket.body}</p>
            {ticket.isStaff && (
              <dl className="ds-admin-facts">
                <dt>Contact</dt>
                <dd>{ticket.email}</dd>
                <dt>Staff email</dt>
                <dd>{emailLabels[ticket.notificationStatus]}</dd>
                {ticket.listingId && (
                  <>
                    <dt>Property</dt>
                    <dd>
                      <Link
                        className="ds-link"
                        href={`/listings/${ticket.listingId}`}
                      >
                        Open listing
                      </Link>{" "}
                      ·{" "}
                      {ticket.listingHeld
                        ? "On moderation hold"
                        : "No moderation hold"}
                    </dd>
                  </>
                )}
              </dl>
            )}
            {ticket.isStaff &&
              ["failed", "unconfigured"].includes(
                ticket.notificationStatus,
              ) && (
                <div className="ds-admin-actions">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      perform(() => retry({ id }), "Notification queued")
                    }
                  >
                    Retry staff notification
                  </Button>
                </div>
              )}
            {ticket.isStaff && ticket.evidence && (
              <details className="ds-admin-history">
                <summary>Original reported content</summary>
                <pre>{ticket.evidence}</pre>
              </details>
            )}
          </div>
        </Widget>
        {ticket.isStaff && (
          <Widget
            title="Staff review"
            description="Actions are logged privately."
          >
            <form
              className="ds-admin-card"
              onSubmit={(e) => {
                e.preventDefault();
                void perform(async () => {
                  await review({
                    id,
                    status: nextStatus,
                    note,
                    listingAction:
                      listingAction === "none" ? undefined : listingAction,
                    ...(contactAction === "none"
                      ? {}
                      : {
                          contactAction,
                          expectedContactRevision: contactRevision ?? undefined,
                        }),
                  });
                  setNote("");
                  setListingAction("none");
                  setContactAction("none");
                  setContactRevision(null);
                }, "Review saved");
              }}
            >
              <SelectField
                label="Set status"
                value={nextStatus}
                onValueChange={(v) => setNextStatus(v as CaseStatus)}
                options={statusOptions}
              />
              {ticket.listingId && (
                <SelectField
                  label="Listing action"
                  value={listingAction}
                  onValueChange={(v) => setListingAction(v as Action)}
                  options={[
                    { value: "none", label: "No action" },
                    {
                      value: "hold",
                      label: "Hide listing and block publishing",
                    },
                    {
                      value: "release",
                      label: "Release hold, keep current visibility",
                    },
                  ]}
                />
              )}
              {ticket.contactReview && (
                <div className="ds-admin-note">
                  <p>
                    <strong>{ticket.contactReview.name}</strong>{" "}
                    {ticket.contactReview.restricted ? (
                      <Status tone="critical">Contact disabled</Status>
                    ) : (
                      <Status>No contact review</Status>
                    )}
                  </p>
                  {ticket.contactReview.restricted &&
                    !ticket.contactReview.caseRestricted && (
                      <p>Another case still restricts this account.</p>
                    )}
                  {ticket.contactReview.canReview ? (
                    <SelectField
                      label="Account contact action"
                      value={contactAction}
                      onValueChange={(v) => {
                        setContactAction(v as Action);
                        setContactRevision(ticket.contactReview!.revision);
                      }}
                      options={[
                        { value: "none", label: "No action" },
                        {
                          value: "hold",
                          label: "Disable contact during this review",
                        },
                        {
                          value: "release",
                          label: "Release this case's restriction",
                        },
                      ]}
                    />
                  ) : null}
                  <p className="ds-caption">
                    Pauses new messages and contact details across the
                    marketplace. History and support access stay. Releasing this
                    case does not release other cases or undo blocks.
                  </p>
                </div>
              )}
              <label className="ds-field">
                Private review note
                <Textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  required
                  minLength={3}
                  maxLength={2000}
                  placeholder="What you checked and why"
                />
              </label>
              <div className="ds-admin-actions ds-admin-actions--end">
                <Button type="submit" disabled={busy || note.trim().length < 3}>
                  {busy ? "Saving…" : "Save review"}
                </Button>
              </div>
              <History id={id} />
            </form>
          </Widget>
        )}
        <Widget
          title="Conversation"
          description="Newest first"
          className="ds-full"
        >
          <div className="ds-admin-card">
            <form
              className="ds-admin-list"
              onSubmit={(e) => {
                e.preventDefault();
                void perform(
                  async () => {
                    await reply({ id, body, internal });
                    setBody("");
                  },
                  internal ? "Private note saved" : "Reply sent",
                );
              }}
            >
              <label className="ds-field">
                {internal
                  ? "Private staff note"
                  : ticket.isStaff
                    ? "Reply to requester"
                    : "Add a message"}
                <Textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  required
                  maxLength={5000}
                  rows={4}
                />
              </label>
              <div className="ds-admin-actions ds-admin-actions--end">
                {ticket.isStaff && (
                  <CheckField checked={internal} onCheckedChange={setInternal}>
                    Staff only, never emailed
                  </CheckField>
                )}
                <Button type="submit" disabled={busy || !body.trim()}>
                  {busy ? "Saving…" : internal ? "Save private note" : "Send"}
                </Button>
              </div>
            </form>
            {status === "LoadingFirstPage" ? (
              <p className="ds-caption">Loading replies…</p>
            ) : !results.length ? (
              <p className="ds-caption">No replies yet.</p>
            ) : (
              <div className="ds-admin-list">
                {results.map((r) => (
                  <Panel key={r._id} className="ds-admin-card">
                    <p className="ds-admin-meta">
                      <strong>
                        {r.internal
                          ? "Private staff note"
                          : r.staff
                            ? "Support team"
                            : "Requester"}
                      </strong>
                      <span>{formatDateTime(r.createdAt)}</span>
                      {ticket.isStaff && r.emailStatus && (
                        <Status
                          tone={
                            r.emailStatus === "failed" ? "critical" : "neutral"
                          }
                        >
                          {replyEmail[r.emailStatus]}
                        </Status>
                      )}
                    </p>
                    <p className="ds-admin-quote">{r.body}</p>
                    {ticket.isStaff &&
                      r.emailStatus &&
                      ["failed", "unconfigured"].includes(r.emailStatus) && (
                        <div className="ds-admin-actions">
                          <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() =>
                              perform(
                                () => retry({ id, replyId: r._id }),
                                "Reply email queued",
                              )
                            }
                          >
                            Retry email
                          </Button>
                        </div>
                      )}
                  </Panel>
                ))}
              </div>
            )}
            {status === "CanLoadMore" && (
              <Button variant="secondary" onClick={() => loadMore(20)}>
                Older replies
              </Button>
            )}
          </div>
        </Widget>
      </div>
    </div>
  );
}
