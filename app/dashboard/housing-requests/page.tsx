"use client";

import { useState } from "react";
import { useConvexAuth, useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { toast } from "sonner";
import {
  PageHeader,
  Panel,
  Button,
  ActionLink,
  Empty,
  Status,
} from "@/components/ui-system/primitives";
import {
  DirectoryFoot,
  formatDollars,
  formatStayDate,
} from "@/components/admin/admin-ui";
import { DAY } from "@/lib/stays";
import { errorMessage } from "@/lib/errors";

const states: Record<
  string,
  { label: string; tone: "neutral" | "positive" | "caution" | "critical" }
> = {
  open: { label: "Open", tone: "caution" },
  fulfilled: { label: "Housing found", tone: "positive" },
  closed: { label: "Closed", tone: "neutral" },
};

export default function HousingRequestsPage() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(
    api.housingRequests.getMine,
    isAuthenticated ? {} : "skip",
    { initialNumItems: 20 },
  );
  const close = useMutation(api.housingRequests.close),
    fulfill = useMutation(api.housingRequests.markFulfilled);
  const [busy, setBusy] = useState<string | null>(null);
  async function update(id: Id<"housingRequests">, found: boolean) {
    setBusy(id);
    try {
      await (found ? fulfill : close)({ id });
      toast.success(found ? "Marked as housing found" : "Request closed");
    } catch (e) {
      toast.error(errorMessage(e, "Could not update this request."));
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="ds-page">
      <PageHeader
        title="Housing requests"
        description="Property owners with matching homes reply in your messages. Close a request when your plans change or you find a place. You can keep up to 5 open."
        action={
          <ActionLink variant="primary" href="/housing-request">
            New request
          </ActionLink>
        }
      />
      {status === "LoadingFirstPage" ? (
        <Panel>
          <Empty title="Loading requests…" />
        </Panel>
      ) : !results.length ? (
        <Panel>
          <Empty
            title="No housing requests yet"
            action={
              <ActionLink href="/housing-request">
                Describe what you need
              </ActionLink>
            }
          >
            Tell property owners where and when you need a place, and they reach out with
            homes that fit.
          </Empty>
        </Panel>
      ) : (
        <div className="ds-admin-list">
          {results.map((r) => {
            const state = states[r.status] ?? {
              label: r.status,
              tone: "neutral" as const,
            };
            return (
              <Panel key={r._id} className="ds-admin-card">
                <header>
                  <div>
                    <h2>
                      {r.city}, {r.state}
                    </h2>
                    {r.agencyName && (
                      <p className="ds-admin-meta">
                        <span>{r.agencyName}</span>
                        <span>{r.travelerName}</span>
                      </p>
                    )}
                  </div>
                  <Status tone={state.tone}>{state.label}</Status>
                </header>
                <dl className="ds-admin-facts">
                  <dt>Dates</dt>
                  <dd>
                    {formatStayDate(r.moveInDate)} to{" "}
                    {formatStayDate(
                      r.moveOutDate ?? r.moveInDate + r.duration * 30 * DAY,
                    )}
                  </dd>
                  <dt>Budget</dt>
                  <dd>
                    Up to {formatDollars(r.maxBudget)}/mo · {r.bedrooms}+{" "}
                    {r.bedrooms === 1 ? "bedroom" : "bedrooms"}
                  </dd>
                  {r.nearbyCities?.length ? (
                    <>
                      <dt>Also considering</dt>
                      <dd>{r.nearbyCities.join(", ")}</dd>
                    </>
                  ) : null}
                  <dt>Contact</dt>
                  <dd>
                    {r.contactPreference === "phone"
                      ? "Messages and verified phone"
                      : "Messages only"}
                  </dd>
                </dl>
                {r.status === "open" && (
                  <p className="ds-caption">
                    {r.matchingStatus === "matching"
                      ? "Checking active homes. "
                      : ""}
                    {(r.matchedProperties ?? 0) === 1
                      ? "1 home matches"
                      : `${r.matchedProperties ?? 0} homes match`}{" "}
                    so far. Owners confirm availability when they reply.
                  </p>
                )}
                <div className="ds-admin-actions">
                  <ActionLink href="/dashboard/messages">
                    Owner replies
                  </ActionLink>
                  {r.status === "open" && (
                    <>
                      <Button
                        disabled={busy !== null}
                        onClick={() => void update(r._id, true)}
                      >
                        {busy === r._id ? "Saving…" : "I found housing"}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy !== null}
                        onClick={() => void update(r._id, false)}
                      >
                        Close request
                      </Button>
                    </>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <Panel>
          <DirectoryFoot
            status={status}
            loaded={results.length}
            noun={results.length === 1 ? "request" : "requests"}
            onMore={() => loadMore(20)}
          />
        </Panel>
      )}
    </div>
  );
}
