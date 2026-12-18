"use client";

import { useState } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, usePaginatedQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  ActionLink,
  Button,
  Empty,
  PageHeader,
  Status,
  Widget,
} from "@/components/ui-system/primitives";
import { MotionText } from "@/components/public-experience/motion";
import { useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
import {
  formatCents,
  isPastAnswerBy,
  stayRange,
  statusLabel,
  statusTone,
} from "@/lib/stays";
import styles from "@/components/booking.module.css";

const moment = (n: number) =>
  new Date(n).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export default function InquiriesPage() {
  const { isAuthenticated } = useConvexAuth();
  const me = useCurrentAccount();
  const as = me?.role === "landlord" ? "landlord" : "tenant";
  const host = as === "landlord";
  const [busy, setBusy] = useState<string | null>(null);
  const { results, status, loadMore } = usePaginatedQuery(
    api.inquiries.getMine,
    isAuthenticated && me && me.role !== "admin" ? { as } : "skip",
    { initialNumItems: 20 },
  );
  const respond = useMutation(api.inquiries.respond);
  const respondToOffer = useMutation(api.inquiries.respondToOffer);
  const invite = useMutation(api.reviewNotices.requestReview);
  async function act(
    id: Id<"bookingInquiries">,
    fn: () => Promise<unknown>,
    success: string,
  ) {
    setBusy(id);
    try {
      await fn();
      toast.success(success);
    } catch (e) {
      toast.error(errorMessage(e, "Could not update this stay."));
    } finally {
      setBusy(null);
    }
  }
  const open = results.filter(
    (i) =>
      (i.status === "pending" || i.status === "offered") && !isPastAnswerBy(i),
  ).length;
  return (
    <div className="ds-page">
      <PageHeader
        eyebrow="Bookings"
        title={host ? "Inquiries & stays" : "My inquiries & stays"}
        description={
          host
            ? "Answer stay requests before they expire, send special offers and keep confirmed stays on track."
            : "Track your stay requests, special offers from owners and confirmed stays."
        }
        action={
          host ? (
            <ActionLink href="/dashboard/landlord/calendar">
              Host calendar
            </ActionLink>
          ) : (
            <ActionLink href="/search">Browse rentals</ActionLink>
          )
        }
      />
      <Widget
        title={host ? "Requests and stays" : "Your requests and stays"}
        description={
          status === "LoadingFirstPage"
            ? undefined
            : open
              ? `${open} waiting for ${host ? "an answer" : "a reply"}`
              : "Nothing waiting for an answer"
        }
      >
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading inquiries…" />
        ) : results.length === 0 ? (
          <Empty
            title="No inquiries yet"
            action={
              <ActionLink
                href={host ? "/dashboard/landlord/listings" : "/search"}
              >
                {host ? "Manage listings" : "Browse rentals"}
              </ActionLink>
            }
          >
            {host
              ? "Stay requests from travelers appear here. You can also send a special offer from any conversation."
              : "Find a rental and send the owner your proposed stay dates."}
          </Empty>
        ) : (
          <div className="ds-table-wrap">
            <table className={`ds-table ${styles.stackTable}`}>
              <thead>
                <tr>
                  <th>Stay</th>
                  <th>{host ? "Traveler" : "Owner"}</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((i) => {
                  const expired = isPastAnswerBy(i);
                  const label = expired
                    ? i.origin === "offer"
                      ? "Offer expired"
                      : "Expired"
                    : statusLabel(
                        i.status,
                        i.origin,
                        host ? "owner" : "traveler",
                      );
                  return (
                    <tr key={i._id}>
                      <td>
                        <Link
                          className={styles.titleLink}
                          href={`/dashboard/inquiries/${i._id}`}
                        >
                          {i.title}
                        </Link>
                        <span className={styles.tableSub}>
                          {stayRange(i.moveIn, i.moveOut)} · {i.occupants}{" "}
                          {i.occupants === 1 ? "occupant" : "occupants"}
                          {i.pets ? " · pets" : ""}
                          {i.offerMonthlyRateCents !== undefined &&
                            ` · ${formatCents(i.offerMonthlyRateCents)}/mo offered`}
                        </span>
                      </td>
                      <td>
                        {host ? (
                          <Link
                            className={styles.titleLink}
                            href={`/travelers/${i.tenantId}`}
                          >
                            {i.otherName}
                          </Link>
                        ) : (
                          i.otherName
                        )}
                      </td>
                      <td>
                        <Status
                          tone={expired ? "neutral" : statusTone(i.status)}
                        >
                          <MotionText text={label} />
                        </Status>
                        {!expired &&
                          i.expiresAt &&
                          (i.status === "pending" ||
                            i.status === "offered") && (
                            <span className={styles.tableSub}>
                              Answer by {moment(i.expiresAt)}
                            </span>
                          )}
                      </td>
                      <td>
                        <div className={styles.tableActions}>
                          {!expired && i.status === "offered" && !host && (
                            <>
                              <Button
                                variant="primary"
                                disabled={busy !== null}
                                onClick={() =>
                                  act(
                                    i._id,
                                    () =>
                                      respondToOffer({
                                        id: i._id,
                                        decision: "accepted",
                                      }),
                                    "Offer accepted. Your stay is confirmed.",
                                  )
                                }
                              >
                                Accept offer
                              </Button>
                              <Button
                                variant="ghost"
                                disabled={busy !== null}
                                onClick={() =>
                                  act(
                                    i._id,
                                    () =>
                                      respondToOffer({
                                        id: i._id,
                                        decision: "declined",
                                      }),
                                    "Offer declined",
                                  )
                                }
                              >
                                Decline
                              </Button>
                            </>
                          )}
                          {!expired && i.status === "pending" && host && (
                            <Button
                              variant="primary"
                              disabled={busy !== null}
                              onClick={() =>
                                act(
                                  i._id,
                                  () =>
                                    respond({
                                      id: i._id,
                                      decision: "accepted",
                                    }),
                                  "Stay confirmed and dates reserved",
                                )
                              }
                            >
                              Accept
                            </Button>
                          )}
                          {i.canReview && (
                            <Button
                              variant="ghost"
                              disabled={busy !== null}
                              onClick={() =>
                                act(
                                  i._id,
                                  () => invite({ inquiryId: i._id }),
                                  "Review invitation saved",
                                )
                              }
                            >
                              Ask for a review
                            </Button>
                          )}
                          <ActionLink
                            variant="secondary"
                            href={`/dashboard/inquiries/${i._id}`}
                          >
                            {i.status === "pending" && host && !expired
                              ? "Review"
                              : "Details"}
                          </ActionLink>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {(status === "CanLoadMore" || status === "LoadingMore") && (
          <div className="ds-widget-footer">
            <Button
              variant="secondary"
              disabled={status === "LoadingMore"}
              onClick={() => loadMore(20)}
            >
              {status === "LoadingMore" ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </Widget>
    </div>
  );
}
