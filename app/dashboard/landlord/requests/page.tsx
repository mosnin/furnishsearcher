"use client";

import { previewOnly } from "@/lib/preview-services";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useConvexAuth,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useContactClock } from "@/components/listing-phone-contact";
import { DeleteLeadDialog } from "@/components/delete-lead-dialog";
import { LeadEmailPreferences } from "@/components/lead-email-preferences";
import {
  ActionLink,
  Button,
  CheckField,
  Empty,
  PageHeader,
  Status,
  Widget,
} from "@/components/ui-system/primitives";
import { ChatCircle } from "@phosphor-icons/react";
import { DAY, formatCents, stayRange } from "@/lib/stays";
import { useAuthState } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
import styles from "@/components/booking.module.css";

type InboxItem = FunctionReturnType<
  typeof api.housingRequests.inbox
>["page"][number];

function RequestCard({ item }: { item: InboxItem }) {
  const router = useRouter();
  const { request: r } = item;
  const [expanded, setExpanded] = useState(false);
  const [listingId, setListingId] = useState<Id<"listings"> | "">("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState("");
  const markRead = useMutation(api.housingRequests.markRead);
  const reply = useMutation(api.housingRequests.reply);
  const {
    results: properties,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.housingRequests.matchingProperties,
    expanded && !item.contactRestricted
      ? { requestId: r._id, orderVersion: 1 }
      : "skip",
    { initialNumItems: 20 },
  );
  const chosen = listingId
    ? properties.find((p) => p.listingId === listingId)
    : properties[0];
  useEffect(
    () => setAcknowledged(false),
    [chosen?.listingId, chosen?.differenceKey],
  );
  const contactOption = item.response
    ? properties.find((p) => p.listingId === item.response!.listingId)
    : chosen;
  const contact = useQuery(
    api.housingRequests.leadContact,
    expanded && !item.contactRestricted && contactOption
      ? { requestId: r._id, listingId: contactOption.listingId }
      : "skip",
  );
  const contactNow = useContactClock(contact?.expiresAt);
  const requestNow = useContactClock(r.moveInDate + DAY);
  const groups = new Map<string, typeof properties>();
  for (const option of properties) {
    const key = option.propertyId ?? option.listingId;
    groups.set(key, [...(groups.get(key) ?? []), option]);
  }
  const active =
    r.status === "open" && r.moveInDate >= Math.floor(requestNow / DAY) * DAY;
  async function expand() {
    setExpanded(!expanded);
    if (!item.read)
      try {
        await markRead({ deliveryId: item.deliveryId });
      } catch {
        /* Reply remains authorized independently. */
      }
  }
  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setError("");
    try {
      const id = await reply({
        requestId: r._id,
        listingId: chosen.listingId,
        message,
        ...(chosen.kind === "unmatched"
          ? {
              acknowledgeDifferences: acknowledged,
              expectedDifferences: chosen.differenceKey,
            }
          : {}),
      });
      router.push(`/dashboard/messages?conv=${id}`);
    } catch (e) {
      setError(errorMessage(e, "Unable to send your reply."));
    } finally {
      setBusy(false);
    }
  }
  const maxReply =
    chosen?.maxReplyLength ?? (chosen?.kind === "unmatched" ? 1700 : 2000);
  return (
    <article className="ds-task-row">
      <div className={styles.leadBody}>
        <div className={styles.headline}>
          <Status tone={active ? "positive" : "neutral"}>
            {active
              ? "Open"
              : r.status === "open"
                ? "Dates passed"
                : r.status[0].toUpperCase() + r.status.slice(1)}
          </Status>
          <Status>
            {item.kind === "unmatched"
              ? "Unmatched when delivered"
              : "Matched when delivered"}
          </Status>
          {!item.read && <Status tone="caution">New</Status>}
        </div>
        <h3>
          {r.city}, {r.state} · up to{" "}
          {formatCents(Math.round(r.maxBudget * 100))}/mo
        </h3>
        <p>
          {item.name}
          {r.travelerName ? ` · ${r.travelerName}` : ""} ·{" "}
          {stayRange(
            r.moveInDate,
            r.moveOutDate ?? r.moveInDate + r.duration * 30 * DAY,
          )}{" "}
          · {r.bedrooms}+ bedrooms
          {r.occupants ? ` · ${r.occupants} occupants` : ""}
          {r.petFriendly ? " · pets" : ""}
        </p>
        {r.workplace && <p>Workplace: {r.workplace}</p>}
        {r.description && <p className={styles.quote}>{r.description}</p>}
        {item.contactRestricted && (
          <p role="status" className={styles.locked}>
            Account review: contact disabled. Contact details and new messages
            are paused while the review is in progress. Existing conversations
            remain readable.
          </p>
        )}
        {item.response && (
          <div className={styles.locked}>
            <span>
              <strong>
                First offered: {item.response.title}
                {item.response.unitName ? ` · ${item.response.unitName}` : ""}
              </strong>
              <br />
              This request already has a response. Continue that conversation
              when discussing other units. No booking is confirmed.
            </span>
          </div>
        )}
        {item.historyNeedsReview && (
          <p className={styles.error}>
            An earlier response needs support review. Your existing
            conversations remain in Messages.
          </p>
        )}
        <div className={styles.actions}>
          {item.response && (
            <ActionLink
              variant="primary"
              href={`/dashboard/messages?conv=${item.response.conversationId}`}
            >
              Continue conversation
            </ActionLink>
          )}
          <Button
            variant="secondary"
            onClick={expand}
            disabled={item.contactRestricted}
          >
            {expanded ? "Hide properties" : "Review my properties"}
          </Button>
          <DeleteLeadDialog
            deliveryId={item.deliveryId}
            traveler={r.travelerName ?? item.name}
            location={`${r.city}, ${r.state}`}
            disabled={busy}
          />
        </div>
        {expanded && !item.contactRestricted && (
          <div className={styles.fields}>
            {listingId && !chosen && status !== "LoadingFirstPage" && (
              <p role="status" className={styles.error}>
                Your selected rental is no longer eligible. Choose another
                available option before replying; your draft is kept.
              </p>
            )}
            {status === "LoadingFirstPage" ? (
              <p role="status" className={styles.muted}>
                Checking current availability…
              </p>
            ) : properties.length === 0 ? (
              <p className={styles.muted}>
                None of the properties shown so far are eligible. Check
                availability, publication status and lead preferences, or load
                more properties.
              </p>
            ) : (
              <>
                <label className="ds-field" htmlFor={`property-${r._id}`}>
                  <span>Choose a property and rental space</span>
                  <select
                    id={`property-${r._id}`}
                    className="ds-input"
                    disabled={busy}
                    value={chosen?.listingId ?? ""}
                    onChange={(e) =>
                      setListingId(e.target.value as Id<"listings">)
                    }
                  >
                    <option value="" disabled>
                      Choose a rental space
                    </option>
                    {[...groups.entries()].map(([key, options]) => (
                      <optgroup
                        key={key}
                        label={options[0].propertyTitle ?? options[0].title}
                      >
                        {options.map((p) => (
                          <option key={p.listingId} value={p.listingId}>
                            {p.unitName ?? p.title} ·{" "}
                            {formatCents(Math.round(p.price * 100))}/mo
                            {p.kind === "unmatched"
                              ? " · Differences to review"
                              : ""}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <p className={styles.policyNote}>
                  Properties are grouped; suggestions use recorded match,
                  requested city, bedrooms and rent. Current availability is
                  checked again when you reply.
                </p>
                {contact?.phone &&
                  contact.expiresAt &&
                  contact.expiresAt > contactNow && (
                    <p>
                      Traveler shared their phone for this currently matching
                      rental
                      {contact.phoneTestMode
                        ? " (test account confirmation)"
                        : ""}
                      :{" "}
                      <a className="ds-link" href={`tel:${contact.phone}`}>
                        {contact.phone}
                      </a>
                    </p>
                  )}
                {chosen && (
                  <Link
                    className="ds-link"
                    href={`/listings/${chosen.listingId}`}
                  >
                    View property details
                  </Link>
                )}
                {chosen?.kind === "unmatched" && (
                  <div className={styles.locked}>
                    <span>
                      <strong>
                        This rental does not meet every requirement
                      </strong>
                      <dl className={styles.facts}>
                        {chosen.differences?.map((d) => (
                          <div key={d.field}>
                            <dt>{d.field}</dt>
                            <dd>
                              Requested {d.requested} · listed {d.offered}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      Discuss alternatives without confirming a booking.
                      Occupancy limits, stay requirements and current
                      availability still apply.
                    </span>
                  </div>
                )}
                {item.response ||
                item.historyNeedsReview ? null : chosen?.conversationId ? (
                  <div className={styles.actions}>
                    <ActionLink
                      variant="primary"
                      href={`/dashboard/messages?conv=${chosen.conversationId}`}
                    >
                      Continue conversation
                    </ActionLink>
                  </div>
                ) : (
                  active &&
                  chosen && (
                    <form onSubmit={send} className={styles.fields}>
                      <label className="ds-field" htmlFor={`reply-${r._id}`}>
                        <span>Introduce your property</span>
                        <textarea
                          id={`reply-${r._id}`}
                          className="ds-input ds-textarea"
                          value={message}
                          onChange={(e) => {
                            if (!listingId && chosen)
                              setListingId(chosen.listingId);
                            setMessage(e.target.value);
                          }}
                          maxLength={maxReply}
                          required
                          placeholder="Let the traveler know how your property fits their needs."
                        />
                      </label>
                      <p className={styles.counter}>
                        {message.length}/{maxReply.toLocaleString("en-US")} ·
                        the offered rental space is included in your reply
                      </p>
                      {chosen?.kind === "unmatched" && (
                        <CheckField
                          checked={acknowledged}
                          onCheckedChange={(value) => {
                            if (busy) return;
                            if (!listingId && chosen)
                              setListingId(chosen.listingId);
                            setAcknowledged(value);
                          }}
                        >
                          I reviewed these differences and will explain my
                          proposed alternative terms. This does not confirm a
                          booking.
                        </CheckField>
                      )}
                      {error && (
                        <p className={styles.error} role="alert">
                          {error}
                        </p>
                      )}
                      <div className={styles.actions}>
                        <Button
                          type="submit"
                          disabled={
                            busy ||
                            !message.trim() ||
                            message.trim().length >
                              (chosen?.maxReplyLength ?? 2000) ||
                            (chosen?.kind === "unmatched" && !acknowledged)
                          }
                        >
                          <ChatCircle size={14} />
                          {busy ? "Sending…" : "Send private reply"}
                        </Button>
                      </div>
                    </form>
                  )
                )}
              </>
            )}
            {status === "CanLoadMore" && (
              <div className={styles.actions}>
                <Button variant="secondary" onClick={() => loadMore(20)}>
                  Show more properties
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default function TenantRequestsPage() {
  const { authUserId: userId, isLoaded } = useAuthState();
  if (!isLoaded)
    return (
      <div className="ds-page">
        <Empty title="Loading account…" />
      </div>
    );
  return userId ? (
    <AccountRequests key={userId} />
  ) : (
    <div className="ds-page">
      <Empty title="Sign in to view traveler leads" />
    </div>
  );
}
function AccountRequests() {
  const { isAuthenticated } = useConvexAuth();
  const preferences = useQuery(
    api.housingRequests.leadPreferences,
    isAuthenticated ? {} : "skip",
  );
  const savePreferences = useMutation(api.housingRequests.setLeadPreferences);
  const [savingPreferences, setSavingPreferences] = useState(false);
  async function changePreferences(change: {
    receiveUnmatched?: boolean;
    emailEnabled?: boolean;
  }) {
    setSavingPreferences(true);
    try {
      await savePreferences(change);
    } catch (error) {
      toast.error(errorMessage(error, "Could not save lead preferences."));
    } finally {
      setSavingPreferences(false);
    }
  }
  const { results, status, loadMore } = usePaginatedQuery(
    api.housingRequests.inbox,
    isAuthenticated ? {} : "skip",
    { initialNumItems: 20 },
  );
  return (
    <div className="ds-page">
      <PageHeader
        eyebrow="Leads"
        title="Traveler housing requests"
        description="Requests delivered to your rentals. Reply privately; closed, fulfilled and expired requests leave this list."
        action={
          <ActionLink href="/dashboard/inquiries">Inquiries & stays</ActionLink>
        }
      />
      <Widget
        title="Lead preferences"
        description="Unmatched lead intake applies to all your rental spaces."
      >
        <div className={styles.body}>
          <CheckField
            checked={preferences?.receiveUnmatched ?? false}
            onCheckedChange={(value) => {
              if (!preferences || savingPreferences) return;
              changePreferences({ receiveUnmatched: value });
            }}
          >
            Receive unmatched leads: requests in your area with compatible dates
            but a different budget or other requirements.
          </CheckField>
          {!previewOnly && (
            <div className={styles.sectionDivider}>
              <LeadEmailPreferences />
            </div>
          )}
          <p className={styles.policyNote}>
            Enabling unmatched leads scans your published rentals for open
            requests; results may arrive as the scan completes. Calendar
            conflicts are excluded. Phone contact is not shared with an owner
            who has only received an unmatched request.
          </p>
        </div>
      </Widget>
      <Widget
        title="Delivered requests"
        description={
          status === "LoadingFirstPage"
            ? undefined
            : `${results.filter((item) => !item.read).length} new`
        }
      >
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading requests…" />
        ) : results.length === 0 ? (
          <Empty
            title={
              status === "CanLoadMore"
                ? "No requests shown yet"
                : "No delivered requests yet"
            }
            action={
              <ActionLink href="/dashboard/landlord/listings">
                Manage listings
              </ActionLink>
            }
          >
            Keep your listing details and calendar up to date so travelers with
            suitable requests can find you.
          </Empty>
        ) : (
          <div className="ds-task-list">
            {results.map((item) => (
              <RequestCard key={item.deliveryId} item={item} />
            ))}
          </div>
        )}
        {(status === "CanLoadMore" || status === "LoadingMore") && (
          <div className="ds-widget-footer">
            <Button
              variant="secondary"
              disabled={status === "LoadingMore"}
              onClick={() => loadMore(20)}
            >
              {status === "LoadingMore" ? "Loading…" : "Load more requests"}
            </Button>
          </div>
        )}
      </Widget>
    </div>
  );
}
