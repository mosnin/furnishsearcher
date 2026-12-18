"use client";
import { useState } from "react";
import { useConvexAuth, usePaginatedQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import { Star } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  PageHeader,
  Panel,
  Button,
  SelectField,
  CheckField,
  Empty,
  Status,
  ViewTabs,
} from "@/components/ui-system/primitives";
import {
  DirectoryFoot,
  Textarea,
  formatDateTime,
  formatStayDate,
} from "@/components/admin/admin-ui";
import { errorMessage } from "@/lib/errors";

type View =
  | "pending"
  | "approved"
  | "rejected"
  | "removed"
  | "responses"
  | "reports"
  | "legacy";
type Row = FunctionReturnType<typeof api.reviews.queue>["page"][number];
const tabs = [
  { value: "pending", label: "Pending" },
  { value: "responses", label: "Responses" },
  { value: "reports", label: "Reports" },
  { value: "approved", label: "Published" },
  { value: "rejected", label: "Declined" },
  { value: "removed", label: "Removed" },
  { value: "legacy", label: "Legacy" },
];
const statusTone: Record<
  string,
  "neutral" | "positive" | "caution" | "critical"
> = {
  pending: "caution",
  approved: "positive",
  rejected: "critical",
  removed: "critical",
};
const statusLabel: Record<string, string> = {
  pending: "Pending",
  approved: "Published",
  rejected: "Declined",
  removed: "Removed",
};
const label = (value: string) => statusLabel[value] ?? value;

function History({ id }: { id: Id<"reviews"> }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.reviews.history,
    { id },
    { initialNumItems: 10 },
  );
  return (
    <div className="ds-admin-history">
      {status === "LoadingFirstPage" ? (
        <p className="ds-caption">Loading history…</p>
      ) : !results.length ? (
        <p className="ds-caption">No moderation history yet.</p>
      ) : (
        results.map((r, index) => (
          <details key={`${r.createdAt}-${index}`}>
            <summary>
              {r.action} · revision {r.revision} · {formatDateTime(r.createdAt)}
            </summary>
            <p className="ds-admin-quote">{r.note}</p>
            {r.snapshot && <pre>{r.snapshot}</pre>}
          </details>
        ))
      )}
      {status === "CanLoadMore" && (
        <Button variant="secondary" onClick={() => loadMore(10)}>
          Older events
        </Button>
      )}
    </div>
  );
}

function ModerationCard({ r, view }: { r: Row; view: View }) {
  const [note, setNote] = useState(""),
    [checked, setChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [history, setHistory] = useState(false),
    [reviewed] = useState({ review: r.revision, response: r.responseRevision }),
    [part, setPart] = useState<"review" | "response">(
      view === "responses" ? "response" : "review",
    );
  const moderate = useMutation(api.reviews.moderate),
    resolve = useMutation(api.reviews.resolveFlag),
    revision = reviewed[part],
    stale = revision !== (part === "review" ? r.revision : r.responseRevision),
    noted = note.trim().length >= 3;

  async function decide(
    decision: "approved" | "rejected" | "removed" | "resolve",
  ) {
    setBusy(true);
    try {
      if (decision === "resolve") await resolve({ id: r._id, note });
      else
        await moderate({
          id: r._id,
          part,
          decision,
          expectedRevision: revision,
          note,
          experienceChecked: checked,
        });
      toast.success("Decision saved");
      setNote("");
    } catch (e) {
      toast.error(errorMessage(e, "Could not save this decision."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="ds-admin-card">
      <header>
        <div>
          <h2>{r.listingTitle}</h2>
          <p className="ds-admin-meta">
            <span>{r.reviewerName}</span>
            <span aria-label={`${r.rating} out of 5`}>
              <Star size={11} weight="fill" /> {r.rating}/5
            </span>
            <span>Revision {r.revision}</span>
            <span>
              {r.kind === "traveler" ? "Traveler review" : "Property review"}
            </span>
          </p>
        </div>
        <Status tone={statusTone[r.status] ?? "neutral"}>
          {label(r.status)}
        </Status>
      </header>
      <div>
        <h3>{r.title}</h3>
        <p className="ds-admin-quote">{r.comment}</p>
      </div>
      <dl className="ds-admin-facts">
        <dt>Private phone</dt>
        <dd>{r.phone || "Missing, not verified"}</dd>
        <dt>Stay</dt>
        <dd>
          {r.stayStart ? formatStayDate(r.stayStart) : "Missing"} to{" "}
          {r.stayEnd ? formatStayDate(r.stayEnd) : "Missing"}
        </dd>
        <dt>Stay request</dt>
        <dd>
          {r.bookingId ? "Accepted in the app" : "Arranged outside the app"}
        </dd>
        <dt>Stay context</dt>
        <dd>{r.stayEvidence || "None supplied"}</dd>
      </dl>
      {r.removalRequested && (
        <p className="ds-admin-note">
          <strong>Removal or report reason: </strong>
          {r.removalReason}
        </p>
      )}
      {r.responseDraft && (
        <div className="ds-admin-note">
          <p className="ds-admin-meta">
            <strong>Owner response</strong>
            <span>{label(r.responseStatus ?? "pending")}</span>
            <span>Revision {r.responseRevision}</span>
          </p>
          <p className="ds-admin-quote">{r.responseDraft}</p>
        </div>
      )}
      {r.responseDraft && (
        <SelectField
          label="Decide on"
          value={part}
          onValueChange={(v) => setPart(v as "review" | "response")}
          options={[
            { value: "review", label: "The review" },
            { value: "response", label: "The owner response" },
          ]}
        />
      )}
      {stale && (
        <p role="alert" className="ds-admin-alert">
          The submission changed. Reload this queue and check the new revision.
        </p>
      )}
      <label className="ds-field">
        Decision note, shared with the author
        <Textarea
          maxLength={2000}
          value={note}
          disabled={busy}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      {part === "review" && (
        <CheckField checked={checked} onCheckedChange={setChecked}>
          I checked the stay context and content for privacy, conflicts,
          incentives, threats and relevance. An accepted request alone does not
          prove the stay happened.
        </CheckField>
      )}
      <div className="ds-admin-actions">
        <Button
          disabled={busy || stale || !noted || (part === "review" && !checked)}
          onClick={() => void decide("approved")}
        >
          Publish {part}
        </Button>
        <Button
          variant="secondary"
          disabled={busy || stale || !noted}
          onClick={() => void decide("rejected")}
        >
          Decline
        </Button>
        <Button
          variant="danger"
          disabled={busy || stale || !noted}
          onClick={() => void decide("removed")}
        >
          Remove
        </Button>
        {r.removalRequested && (
          <Button
            variant="secondary"
            disabled={busy || !noted}
            onClick={() => void decide("resolve")}
          >
            Keep and resolve report
          </Button>
        )}
        <Button
          variant="ghost"
          aria-expanded={history}
          onClick={() => setHistory(!history)}
        >
          {history ? "Hide history" : "History"}
        </Button>
      </div>
      {history && <History id={r._id} />}
    </Panel>
  );
}

export default function ReviewModeration() {
  const { isAuthenticated } = useConvexAuth();
  const [view, setView] = useState<View>("pending");
  const { results, status, loadMore } = usePaginatedQuery(
    api.reviews.queue,
    isAuthenticated ? { view } : "skip",
    { initialNumItems: 10 },
  );
  return (
    <div className="ds-page">
      <PageHeader
        title="Review moderation"
        description="Publish reviews on stay experience and content standards, whatever the rating. Legacy reviews need the author to add the missing stay details first."
      />
      <div className="ds-admin-tabs">
        <ViewTabs
          value={view}
          onValueChange={(v) => setView(v as View)}
          tabs={tabs}
        >
          {status === "LoadingFirstPage" ? (
            <Panel>
              <Empty title="Loading the queue…" />
            </Panel>
          ) : !results.length ? (
            <Panel>
              <Empty title="Nothing in this queue">
                Submissions appear here as authors and property owners send them.
              </Empty>
            </Panel>
          ) : (
            <div className="ds-admin-list">
              {results.map((r) => (
                <ModerationCard key={`${view}-${r._id}`} r={r} view={view} />
              ))}
            </div>
          )}
          {status !== "LoadingFirstPage" &&
            (status === "CanLoadMore" || status === "LoadingMore") && (
              <Panel>
                <DirectoryFoot
                  status={status}
                  loaded={results.length}
                  noun={results.length === 1 ? "submission" : "submissions"}
                  onMore={() => loadMore(10)}
                />
              </Panel>
            )}
        </ViewTabs>
      </div>
    </div>
  );
}
