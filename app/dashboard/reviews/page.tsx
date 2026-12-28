"use client";
import { previewOnly } from "@/lib/preview-services";
import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { usePaginatedQuery, useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import { ReviewEmailRequests } from "@/components/review-email-requests";
import { ReviewForm } from "@/components/review-form";
import { ReviewCard } from "@/components/review-card";
import { ReviewActions } from "@/components/review-actions";
import { useCurrentAccount } from "@/components/auth/use-account";
import {
  PageHeader,
  Panel,
  Widget,
  Button,
  ActionLink,
  Empty,
  Status,
} from "@/components/ui-system/primitives";
import "@/components/admin/admin.css";
import { errorMessage } from "@/lib/errors";

const reviewState: Record<
  string,
  { label: string; tone: "neutral" | "positive" | "caution" | "critical" }
> = {
  pending: { label: "In moderation", tone: "caution" },
  approved: { label: "Published", tone: "positive" },
  rejected: { label: "Declined", tone: "critical" },
  removed: { label: "Removed", tone: "critical" },
};

function ReviewHistory() {
  const me = useCurrentAccount();
  const mine = usePaginatedQuery(api.reviews.mine, me ? {} : "skip", {
      initialNumItems: 10,
    }),
    received = usePaginatedQuery(api.reviews.received, me ? {} : "skip", {
      initialNumItems: 10,
    });
  const params = useSearchParams();
  const [edit, setEdit] = useState<(typeof mine.results)[number] | null>(null);
  return (
    <div className="ds-page">
      <PageHeader
        title="Reviews"
        description="Reviews and owner responses are published after staff moderation. For a stay arranged outside Getaway, open the property's review form and add the private stay details."
        action={
          <ActionLink href="/dashboard/support">Contact support</ActionLink>
        }
      />
      <ReviewInvitation me={me ?? null} />
      <ReviewInbox enabled={!!me} />
      {!previewOnly && (
        <ReviewEmailRequests
          enabled={!!me}
          reviewerId={me?._id}
          initialId={params.get("reviewRequest")}
        />
      )}
      <Widget title="Written by you">
        {mine.status === "LoadingFirstPage" ? (
          <Empty title="Loading your reviews…" />
        ) : !mine.results.length ? (
          <Empty
            title="No reviews yet"
            action={
              <ActionLink href="/dashboard/inquiries">Review a stay</ActionLink>
            }
          >
            Review a stay from your requests, or from the property you stayed
            in.
          </Empty>
        ) : (
          <div className="ds-admin-list ds-admin-section">
            {mine.results.map((r) => {
              const state = reviewState[r.status] ?? {
                label: r.status,
                tone: "neutral" as const,
              };
              return (
                <Panel key={r._id} className="ds-admin-card">
                  <header>
                    <div>
                      <h3>{r.title}</h3>
                      <p className="ds-admin-meta">
                        <Link
                          className="ds-link"
                          href={`/listings/${r.listingId}`}
                        >
                          {r.listingTitle}
                        </Link>
                        <span>
                          {r.kind === "traveler"
                            ? "Traveler review"
                            : "Property review"}
                        </span>
                      </p>
                    </div>
                    <Status tone={state.tone}>{state.label}</Status>
                  </header>
                  <p className="ds-admin-quote">{r.comment}</p>
                  {r.moderationNote && (
                    <p className="ds-admin-note">
                      <strong>Staff feedback: </strong>
                      {r.moderationNote}
                    </p>
                  )}
                  <div className="ds-admin-actions">
                    {r.canResubmit && (
                      <Button variant="secondary" onClick={() => setEdit(r)}>
                        {r.status === "removed"
                          ? "Submit a replacement"
                          : "Edit and resubmit"}
                      </Button>
                    )}
                    <ReviewActions id={r._id} />
                  </div>
                </Panel>
              );
            })}
          </div>
        )}
        {(mine.status === "CanLoadMore" || mine.status === "LoadingMore") && (
          <footer className="ds-directory-foot">
            <span />
            <Button
              variant="secondary"
              disabled={mine.status === "LoadingMore"}
              onClick={() => mine.loadMore(10)}
            >
              Load more reviews
            </Button>
          </footer>
        )}
      </Widget>
      <Widget title="About you and your properties">
        {received.status === "LoadingFirstPage" ? (
          <Empty title="Loading received reviews…" />
        ) : !received.results.length && received.status === "Exhausted" ? (
          <Empty title="No published reviews yet">
            Reviews about you or your properties appear here once published.
          </Empty>
        ) : (
          <div className="ds-admin-list ds-admin-section">
            {received.results.map((r) => (
              <ReviewCard key={r._id} {...r} reviewId={r._id} />
            ))}
          </div>
        )}
        {(received.status === "CanLoadMore" ||
          received.status === "LoadingMore") && (
          <footer className="ds-directory-foot">
            <span />
            <Button
              variant="secondary"
              disabled={received.status === "LoadingMore"}
              onClick={() => received.loadMore(10)}
            >
              Load more reviews
            </Button>
          </footer>
        )}
      </Widget>
      {edit && me && (
        <ReviewForm
          key={edit._id}
          listingId={edit.listingId}
          landlordId={edit.landlordId}
          landlordName={edit.listingTitle}
          reviewerId={me._id}
          kind={edit.kind}
          subjectId={edit.subjectId}
          isOpen
          onClose={() => setEdit(null)}
        />
      )}
    </div>
  );
}

function ReviewInvitation({ me }: { me: { _id: Id<"users"> } | null }) {
  const params = useSearchParams(),
    raw = params.get("inquiry"),
    data = useQuery(
      api.reviews.invitationContext,
      me && raw ? { inquiryId: raw as Id<"bookingInquiries"> } : "skip",
    );
  const [open, setOpen] = useState(false);
  if (!raw) return null;
  return (
    <Widget
      title={data ? data.title : "Your stay"}
      description={
        data
          ? data.kind === "traveler"
            ? "Review your traveler"
            : "Review your stay"
          : undefined
      }
      action={
        data?.eligible ? (
          <Button onClick={() => setOpen(true)}>Write a review</Button>
        ) : undefined
      }
    >
      {!data ? (
        <Empty title="Loading stay…" />
      ) : !data.eligible ? (
        <p className="ds-admin-note ds-admin-section">
          Reviews need an accepted request whose stay has started. Only review a
          stay that happened.
        </p>
      ) : null}
      {data && me && open && (
        <ReviewForm
          listingId={data.listingId}
          landlordId={data.landlordId}
          landlordName={data.title}
          reviewerId={me._id}
          subjectId={data.subjectId}
          kind={data.kind}
          bookingId={data.id}
          stayStart={data.moveIn}
          stayEnd={data.moveOut}
          isOpen
          onClose={() => setOpen(false)}
        />
      )}
    </Widget>
  );
}

export default function ReviewsPage() {
  return (
    <Suspense fallback={<Empty title="Loading reviews…" />}>
      <ReviewHistory />
    </Suspense>
  );
}

const emailState: Record<string, string> = {
  pending: "Email sending",
  sent: "Email delivered to provider",
  failed: "Email failed",
  unconfigured: "Email not set up",
};

function ReviewInbox({ enabled }: { enabled: boolean }) {
  const { results, status, loadMore } = usePaginatedQuery(
      api.reviewNotices.mine,
      enabled ? {} : "skip",
      { initialNumItems: 10 },
    ),
    retry = useMutation(api.reviewNotices.retry);
  if (status === "LoadingFirstPage" || !results.length) return null;
  return (
    <Widget title="Updates and invitations">
      <div className="ds-task-list">
        {results.map((n) => (
          <article className="ds-task-row" key={n._id}>
            <div>
              <h3>{n.body}</h3>
              <p>{emailState[n.emailStatus] ?? n.emailStatus}</p>
            </div>
            <div className="ds-row-actions">
              {["failed", "unconfigured"].includes(n.emailStatus) && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await retry({ id: n._id });
                      toast.success("Email retry requested");
                    } catch (e) {
                      toast.error(
                        errorMessage(e, "Could not retry the email."),
                      );
                    }
                  }}
                >
                  Retry email
                </Button>
              )}
              {n.inquiryId && (
                <ActionLink href={`/dashboard/reviews?inquiry=${n.inquiryId}`}>
                  Open stay
                </ActionLink>
              )}
            </div>
          </article>
        ))}
      </div>
      {status === "CanLoadMore" && (
        <footer className="ds-directory-foot">
          <span />
          <Button variant="secondary" onClick={() => loadMore(10)}>
            Older updates
          </Button>
        </footer>
      )}
    </Widget>
  );
}
