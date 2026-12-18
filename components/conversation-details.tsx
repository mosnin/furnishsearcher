"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery, usePaginatedQuery } from "convex/react";
import { CaretDown, CaretUp } from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatDate, formatStayDate } from "@/lib/utils";
import { formatCents, statusLabel, travelerRequest } from "@/lib/stays";
import { Button, Status, ViewTabs } from "./ui-system/primitives";
import { SendOfferButton } from "./send-offer-button";

const money = (cents: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    // Whole-dollar rents read "$2,650", as on the listing and in search.
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);

const STATUS_TONE: Record<string, "neutral" | "positive" | "caution" | "critical"> = {
  pending: "caution",
  offered: "caution",
  accepted: "positive",
  confirmed: "positive",
  declined: "critical",
  cancelled: "critical",
  expired: "neutral",
  withdrawn: "neutral",
};

export function ConversationDetails({
  conversationId,
  listingId,
}: {
  conversationId: Id<"conversations">;
  listingId: Id<"listings">;
}) {
  const [open, setOpen] = useState(false),
    [tab, setTab] = useState("recipient");
  const data = useQuery(api.threadContext.get, { conversationId });
  const {
    results: inquiries,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.threadContext.inquiries,
    // The owner's offer dialog starts from the traveler's requested dates.
    (open && tab === "inquiry") || data?.viewerIsOwner
      ? { conversationId }
      : "skip",
    { initialNumItems: 10 },
  );
  const requested = travelerRequest(inquiries);
  return (
    <div>
      <div className="ds-context-bar">
        <span aria-live="polite">
          {!data
            ? "Loading conversation context…"
            : data.termsAtStart
              ? data.termsAtStart.monthlyRateCents !== null
                ? `Listed at ${money(data.termsAtStart.monthlyRateCents)}/month when this conversation started`
                : "Starting monthly rate unavailable"
              : "Starting monthly rate was not recorded for this conversation"}
        </span>
        {data?.viewerIsOwner && data.property.canOpen && (
          <SendOfferButton
            conversationId={conversationId}
            travelerName={data.recipient?.name}
            defaults={{
              monthlyRateCents: data.property.currentMonthlyRateCents,
              ...(requested
                ? {
                    moveIn: requested.moveIn,
                    moveOut: requested.moveOut,
                    occupants: requested.occupants,
                    pets: requested.pets,
                  }
                : {}),
            }}
          />
        )}
        <Button
          variant="ghost"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls={`details-${conversationId}`}
        >
          <span className="ds-wide-only">
            {open ? "Hide details" : "Conversation details"}
          </span>
          <span className="ds-narrow-only">{open ? "Hide" : "Details"}</span>
          {open ? <CaretUp size={12} /> : <CaretDown size={12} />}
        </Button>
      </div>
      {open && (
        <div id={`details-${conversationId}`} className="ds-context-panel">
          {!data ? (
            <p role="status">Loading details…</p>
          ) : (
            <>
              <p className="ds-caption">
                {data.termsAtStart
                  ? "Conversation started"
                  : "Conversation record created"}{" "}
                {formatDate(data.startedAt)}. The starting rate is a historical
                listing reference.
              </p>
              <ViewTabs
                value={tab}
                onValueChange={setTab}
                tabs={[
                  { value: "recipient", label: "Recipient" },
                  { value: "property", label: "Property" },
                  { value: "inquiry", label: "Stay requests" },
                ]}
              >
                {tab === "recipient" &&
                  (!data.recipient ? (
                    <p>This account is unavailable.</p>
                  ) : (
                    <>
                      <div className="ds-context-person">
                        {data.recipient.image && (
                          <img
                            src={data.recipient.image}
                            alt=""
                            className="ds-avatar"
                          />
                        )}
                        <strong>{data.recipient.name}</strong>
                      </div>
                      {(data.recipient.city || data.recipient.state) && (
                        <p>
                          {[data.recipient.city, data.recipient.state]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      )}
                      {(data.recipient.occupation ||
                        data.recipient.company) && (
                        <p>
                          {[data.recipient.occupation, data.recipient.company]
                            .filter(Boolean)
                            .join(" · ")}{" "}
                          <span className="ds-caption">(self-reported)</span>
                        </p>
                      )}
                      {data.recipient.bio && (
                        <p className="whitespace-pre-wrap break-words">
                          {data.recipient.bio}
                        </p>
                      )}
                      {data.recipient.profilePath && (
                        <Link
                          className="ds-link"
                          href={data.recipient.profilePath}
                        >
                          View profile and reviews
                        </Link>
                      )}
                    </>
                  ))}
                {tab === "property" && (
                  <>
                    <strong>{data.property.title}</strong>
                    <p>
                      {[data.property.city, data.property.state]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    {data.termsAtStart && (
                      <p className="ds-caption">
                        Recorded at start: {data.termsAtStart.title},{" "}
                        {[data.termsAtStart.city, data.termsAtStart.state]
                          .filter(Boolean)
                          .join(", ")}
                        .{" "}
                        {data.termsAtStart.monthlyRateCents !== null
                          ? `${money(data.termsAtStart.monthlyRateCents)}/month.`
                          : "Rate unavailable."}
                      </p>
                    )}
                    {data.property.currentMonthlyRateCents !== null && (
                      <p>
                        Current listed rate:{" "}
                        {money(data.property.currentMonthlyRateCents)}/month
                      </p>
                    )}
                    {data.property.minStayMonths !== null && (
                      <p>
                        Current minimum stay: {data.property.minStayMonths}{" "}
                        {data.property.minStayMonths === 1 ? "month" : "months"}
                      </p>
                    )}
                    {data.property.utilitiesIncluded !== null && (
                      <p>
                        Utilities{" "}
                        {data.property.utilitiesIncluded
                          ? "included"
                          : "not included"}{" "}
                        in the current listing
                      </p>
                    )}
                    {data.property.canOpen ? (
                      <Link className="ds-link" href={`/listings/${listingId}`}>
                        View property
                      </Link>
                    ) : (
                      <p className="ds-caption">
                        Current property details are unavailable. Any recorded
                        starting terms remain above.
                      </p>
                    )}
                  </>
                )}
                {tab === "inquiry" &&
                  (status === "LoadingFirstPage" ? (
                    <p role="status">Loading stay requests…</p>
                  ) : (
                    <>
                      {!inquiries.length && (
                        <p>
                          {status === "Exhausted"
                            ? "No dated stay request is linked to this conversation. Housing-request leads and ordinary messages do not create one."
                            : "No stay requests shown yet. Load more to see older ones."}
                        </p>
                      )}
                      {inquiries.map((inquiry) => (
                        <article key={inquiry.id} className="ds-context-inquiry">
                          <header>
                            <strong>
                              {inquiry.origin === "offer"
                                ? "Special offer"
                                : "Stay request"}
                            </strong>
                            <Status tone={STATUS_TONE[inquiry.status] ?? "neutral"}>
                              {statusLabel(
                                inquiry.status,
                                inquiry.origin,
                                data?.viewerIsOwner ? "owner" : "traveler",
                              )}
                            </Status>
                          </header>
                          {inquiry.offerMonthlyRateCents !== undefined && (
                            <p>
                              Offered at{" "}
                              {formatCents(inquiry.offerMonthlyRateCents)} a
                              month
                              {inquiry.status === "offered" &&
                              inquiry.expiresAt !== undefined
                                ? `, open until ${formatDate(inquiry.expiresAt)}`
                                : ""}
                            </p>
                          )}
                          <p>
                            {formatStayDate(inquiry.moveIn)} –{" "}
                            {formatStayDate(inquiry.moveOut)} (checkout)
                          </p>
                          <p>
                            {inquiry.occupants}{" "}
                            {inquiry.occupants === 1 ? "traveler" : "travelers"}{" "}
                            ·{" "}
                            {inquiry.pets
                              ? "Pets requested"
                              : "No pets requested"}
                          </p>
                          {inquiry.originalRequest ? (
                            <div className="ds-caption">
                              <p>
                                Originally requested:{" "}
                                {formatStayDate(inquiry.originalRequest.moveIn)}{" "}
                                –{" "}
                                {formatStayDate(
                                  inquiry.originalRequest.moveOut,
                                )}{" "}
                                (checkout), {inquiry.originalRequest.occupants}{" "}
                                {inquiry.originalRequest.occupants === 1
                                  ? "traveler"
                                  : "travelers"}
                                {inquiry.originalRequest.pets
                                  ? ", with pets"
                                  : ", no pets"}
                                .
                              </p>
                              <p className="whitespace-pre-wrap break-words">
                                Initial note: {inquiry.originalRequest.message}
                              </p>
                            </div>
                          ) : (
                            <>
                              <p className="ds-caption">
                                The original request snapshot was not recorded
                                for this older request.
                              </p>
                              <p className="whitespace-pre-wrap break-words">
                                Saved note: {inquiry.initialNote}
                              </p>
                            </>
                          )}
                          {!inquiry.explicitlyLinked && (
                            <p className="ds-caption">
                              Older request matched by property and
                              participants.
                            </p>
                          )}
                          <Link
                            href={`/dashboard/inquiries/${inquiry.id}`}
                            className="ds-link"
                          >
                            Manage stay and rental setup
                          </Link>
                        </article>
                      ))}
                      {status === "CanLoadMore" && (
                        <Button variant="secondary" onClick={() => loadMore(10)}>
                          More stay requests
                        </Button>
                      )}
                      {status === "LoadingMore" && (
                        <p role="status">Loading more stay requests…</p>
                      )}
                    </>
                  ))}
              </ViewTabs>
            </>
          )}
        </div>
      )}
    </div>
  );
}
