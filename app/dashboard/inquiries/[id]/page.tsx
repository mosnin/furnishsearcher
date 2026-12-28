"use client";
import { use, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useConvexAuth,
  useQuery,
  useMutation,
  usePaginatedQuery,
} from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ArrowLeft, LockSimple, MapPin } from "@phosphor-icons/react";
import { toast } from "sonner";
import { RentalSteps } from "@/components/rental-steps";
import { SendOfferButton } from "@/components/send-offer-button";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  ActionLink,
  Button,
  CheckField,
  Empty,
  Input,
  PageHeader,
  SelectField,
  Status,
  Widget,
} from "@/components/ui-system/primitives";
import { MotionText } from "@/components/public-experience/motion";
import { useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
import {
  CANCELLATION_POLICIES,
  CANCELLATION_POLICY_NOTE,
} from "@/lib/listing-details";
import {
  bookingEventActorTitle,
  bookingEventTitle,
  formatCents,
  isPastAnswerBy,
  stayDate,
  stayEstimate,
  stayRange,
  statusLabel,
  statusTone,
} from "@/lib/stays";
import styles from "@/components/booking.module.css";

type Booking = FunctionReturnType<typeof api.bookings.get>;
const iso = (n: number) => new Date(n).toISOString().slice(0, 10);
const moment = (n: number) =>
  new Date(n).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const phaseLabel = {
  upcoming: "Upcoming",
  in_stay: "In stay",
  completed: "Completed",
} as const;

function useRun() {
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
    } catch (e) {
      toast.error(errorMessage(e, "Could not update this stay."));
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

/** What the viewer can do now: answer a request or offer, or read its outcome. */
function DecisionPanel({ booking }: { booking: Booking }) {
  const i = booking.inquiry,
    owner = booking.viewer === "owner",
    offer = i.origin === "offer",
    expired = isPastAnswerBy(i);
  const respond = useMutation(api.inquiries.respond),
    respondToOffer = useMutation(api.inquiries.respondToOffer);
  const { busy, run } = useRun();
  if (i.status === "pending")
    return (
      <Widget
        title={owner ? "Answer this stay request" : "Waiting for the owner"}
        description={
          i.expiresAt
            ? expired
              ? "The answer window has closed."
              : `Answer by ${moment(i.expiresAt)}. Unanswered requests expire and count against the response rate.`
            : undefined
        }
      >
        <div className={styles.body}>
          <p className={styles.quote}>{i.message}</p>
          {owner ? (
            <div className={styles.actions}>
              <Button
                variant="primary"
                disabled={busy || expired || booking.cannotMessage}
                onClick={() =>
                  run(
                    () => respond({ id: i._id, decision: "accepted" }),
                    "Stay confirmed and dates reserved",
                  )
                }
              >
                Accept and reserve dates
              </Button>
              {i.conversationId && !expired && !booking.cannotMessage && (
                <SendOfferButton
                  conversationId={i.conversationId}
                  travelerName={booking.otherName}
                  defaults={{
                    moveIn: i.moveIn,
                    moveOut: i.moveOut,
                    occupants: i.occupants,
                    pets: i.pets,
                    monthlyRateCents: booking.monthlyRateCents,
                    replacesInquiryId: i._id,
                  }}
                />
              )}
              <Button
                variant="ghost"
                disabled={busy || expired}
                onClick={() =>
                  run(
                    () => respond({ id: i._id, decision: "declined" }),
                    "Request declined",
                  )
                }
              >
                Decline
              </Button>
            </div>
          ) : (
            <div className={styles.actions}>
              <Button
                variant="secondary"
                disabled={busy || expired}
                onClick={() =>
                  run(
                    () => respond({ id: i._id, decision: "withdrawn" }),
                    "Request withdrawn",
                  )
                }
              >
                Withdraw request
              </Button>
            </div>
          )}
        </div>
      </Widget>
    );
  if (i.status === "offered")
    return (
      <Widget
        title={owner ? "Your special offer" : "Special offer from the owner"}
        description={
          i.expiresAt
            ? expired
              ? "This offer has expired."
              : `${owner ? "The traveler can answer" : "Answer"} by ${moment(i.expiresAt)}.`
            : undefined
        }
      >
        <div className={styles.body}>
          {booking.monthlyRateCents !== null && (
            <p className={styles.offerRate}>
              {formatCents(booking.monthlyRateCents)}
              <small>a month · {stayRange(i.moveIn, i.moveOut)}</small>
            </p>
          )}
          {i.message && <p className={styles.quote}>{i.message}</p>}
          {owner ? (
            <div className={styles.actions}>
              <Button
                variant="secondary"
                disabled={busy || expired}
                onClick={() =>
                  run(
                    () => respondToOffer({ id: i._id, decision: "withdrawn" }),
                    "Offer withdrawn",
                  )
                }
              >
                Withdraw offer
              </Button>
            </div>
          ) : (
            <>
              <p className={styles.muted}>
                Accepting confirms the stay and reserves these dates. You’ll
                then see the exact address and check-in instructions. Rent and
                deposits are paid to the owner directly.
              </p>
              <div className={styles.actions}>
                <Button
                  variant="primary"
                  disabled={busy || expired || booking.cannotMessage}
                  onClick={() =>
                    run(
                      () => respondToOffer({ id: i._id, decision: "accepted" }),
                      "Offer accepted. Your stay is confirmed.",
                    )
                  }
                >
                  Accept offer
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy || expired}
                  onClick={() =>
                    run(
                      () => respondToOffer({ id: i._id, decision: "declined" }),
                      "Offer declined",
                    )
                  }
                >
                  Decline
                </Button>
              </div>
            </>
          )}
        </div>
      </Widget>
    );
  if (
    i.status === "expired" ||
    i.status === "declined" ||
    i.status === "withdrawn"
  )
    return (
      <Widget title={statusLabel(i.status, i.origin, booking.viewer)}>
        <div className={styles.body}>
          <p className={styles.muted}>
            {i.status === "expired"
              ? offer
                ? "The traveler didn’t answer this offer in time. The dates were never reserved."
                : "The owner didn’t answer this request in time. The dates were never reserved."
              : "These dates were never reserved."}{" "}
            {owner
              ? offer
                ? "You can send a new offer from the conversation."
                : ""
              : "Other rentals may still be free for these dates."}
          </p>
          {!owner && (
            <div className={styles.actions}>
              <ActionLink href="/search">Browse rentals</ActionLink>
            </div>
          )}
        </div>
      </Widget>
    );
  return null;
}

function ArrivalPanel({ booking }: { booking: Booking }) {
  const i = booking.inquiry;
  if (i.status !== "accepted" && booking.viewer !== "owner") {
    if (i.status !== "pending" && i.status !== "offered") return null;
    return (
      <Widget title="Address and check-in">
        <div className={styles.body}>
          <p className={styles.locked}>
            <LockSimple size={14} />
            <span>
              The exact address and the owner’s check-in instructions appear
              here once your stay is confirmed. Until then you see the area:{" "}
              {[booking.city, booking.state].filter(Boolean).join(", ") ||
                "not shared"}
              .
            </span>
          </p>
        </div>
      </Widget>
    );
  }
  if (!booking.arrival) return null;
  const a = booking.arrival;
  return (
    <Widget
      title="Address and check-in"
      description={
        booking.viewer === "owner"
          ? i.status === "accepted"
            ? "Shared with the traveler because this stay is confirmed."
            : "Shown to the traveler only once the stay is confirmed."
          : "Private to you and the owner."
      }
    >
      <div className={styles.body}>
        <address className={styles.address}>
          <MapPin size={16} aria-hidden="true" />
          <span>
            {a.address}
            <br />
            {a.city}, {a.state} {a.zip}
          </span>
        </address>
        {a.checkInInstructions ? (
          <p className={styles.quote}>{a.checkInInstructions}</p>
        ) : (
          <p className={styles.muted}>
            {booking.viewer === "owner"
              ? "Add check-in instructions in the listing editor so travelers know how to get in."
              : "The owner hasn’t added check-in instructions yet. Ask them in a message."}
          </p>
        )}
      </div>
    </Widget>
  );
}

function SummaryPanel({ booking }: { booking: Booking }) {
  const i = booking.inquiry;
  const estimate =
    booking.monthlyRateCents !== null
      ? stayEstimate({
          monthlyRateCents: booking.monthlyRateCents,
          moveIn: i.moveIn,
          moveOut: i.moveOut,
          fees: booking.fees,
        })
      : null;
  const policy = booking.cancellationPolicy
    ? CANCELLATION_POLICIES[booking.cancellationPolicy]
    : null;
  return (
    <Widget title="Stay summary">
      <dl className={styles.facts}>
        <div>
          <dt>Move-in</dt>
          <dd>{stayDate(i.moveIn)}</dd>
        </div>
        <div>
          <dt>Checkout</dt>
          <dd>{stayDate(i.moveOut)}</dd>
        </div>
        <div>
          <dt>Guests</dt>
          <dd>
            {i.occupants} {i.occupants === 1 ? "occupant" : "occupants"}
            {i.pets ? " · pets" : ""}
          </dd>
        </div>
        {estimate && (
          <>
            <div>
              <dt>{i.origin === "offer" ? "Offered rate" : "Monthly rate"}</dt>
              <dd>{formatCents(estimate.monthlyRateCents)}</dd>
            </div>
            <div>
              <dt>Rent · {estimate.days} nights</dt>
              <dd>{formatCents(estimate.rentCents)}</dd>
            </div>
            {estimate.fees.map((fee) => (
              <div key={fee.name}>
                <dt>
                  {fee.name}
                  {fee.refundable ? " (refundable)" : ""}
                </dt>
                <dd>{formatCents(fee.cents)}</dd>
              </div>
            ))}
            <div className={styles.total}>
              <dt>Estimated total</dt>
              <dd>{formatCents(estimate.totalCents)}</dd>
            </div>
          </>
        )}
      </dl>
      <div className={styles.body}>
        {estimate && (
          <p className={styles.policyNote}>
            An estimate from the listing’s rate and fees. You agree the final
            amount with your stay partner; Getaway does not take payment.
          </p>
        )}
        <div>
          <p className={styles.sectionTitle}>
            Cancellation policy
            {policy ? `: ${policy.label}` : ""}
          </p>
          <p className={styles.policyNote}>
            {policy
              ? `${policy.summary} ${CANCELLATION_POLICY_NOTE}`
              : booking.viewer === "owner"
                ? "You haven’t stated a cancellation policy. Choose one in the listing editor so travelers know it before they book."
                : "The owner hasn’t stated a cancellation policy. Agree one before you move in."}
          </p>
        </div>
      </div>
    </Widget>
  );
}

function ChangeForm({ booking, owner }: { booking: Booking; owner: boolean }) {
  const [kind, setKind] = useState<"dates" | "cancel">("dates"),
    [start, setStart] = useState(iso(booking.inquiry.moveIn)),
    [end, setEnd] = useState(iso(booking.inquiry.moveOut)),
    [reason, setReason] = useState(""),
    [agreed, setAgreed] = useState(false),
    [busy, setBusy] = useState(false),
    reference = useRef<string | null>(null);
  const propose = useMutation(api.bookings.propose),
    record = useMutation(api.bookings.recordAgreed);
  function changed() {
    reference.current = null;
  }
  const ended = booking.inquiry.moveOut <= Date.now();
  async function submit() {
    setBusy(true);
    try {
      reference.current ??= crypto.randomUUID();
      const args = {
        inquiryId: booking.inquiry._id,
        kind,
        reason,
        expectedRevision: booking.revision,
        clientRequestId: reference.current,
        ...(kind === "dates"
          ? {
              moveIn: Date.parse(`${start}T00:00:00Z`),
              moveOut: Date.parse(`${end}T00:00:00Z`),
            }
          : {}),
      };
      if (agreed && owner) await record({ ...args, agreementConfirmed: true });
      else await propose(args);
      reference.current = null;
      setReason("");
      setAgreed(false);
      toast.success(
        agreed
          ? "Agreed change recorded"
          : "Change request sent. The current dates stay reserved until it’s accepted.",
      );
    } catch (e) {
      toast.error(errorMessage(e, "Could not save the change."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Widget
      title="Change or cancel this stay"
      description="Recording a change updates the calendar only. Leases, deposits and refunds are handled between you."
    >
      <div className={styles.body}>
        <SelectField
          label="Request type"
          value={kind}
          onValueChange={(value) => {
            setKind(value as "dates" | "cancel");
            changed();
          }}
          options={[
            { value: "dates", label: "Adjust or extend dates" },
            { value: "cancel", label: "Cancel stay" },
          ]}
        />
        {kind === "dates" && (
          <div className={styles.grid2}>
            <label className="ds-field">
              <span>Move-in</span>
              <Input
                type="date"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  changed();
                }}
              />
            </label>
            <label className="ds-field">
              <span>Checkout</span>
              <Input
                type="date"
                value={end}
                onChange={(e) => {
                  setEnd(e.target.value);
                  changed();
                }}
              />
            </label>
          </div>
        )}
        <label className="ds-field">
          <span>Reason and agreed terms</span>
          <textarea
            className="ds-input ds-textarea"
            value={reason}
            minLength={10}
            maxLength={2000}
            onChange={(e) => {
              setReason(e.target.value);
              changed();
            }}
            placeholder="Explain the request or summarize what you agreed. Keep documents and payment details out of this form."
          />
        </label>
        {owner && (
          <CheckField
            checked={agreed}
            onCheckedChange={(value) => {
              setAgreed(value);
              changed();
            }}
          >
            The traveler and I already agreed this change. Record it now and
            notify them.
          </CheckField>
        )}
        {kind === "cancel" && (
          <p className={styles.policyNote}>
            A cancellation request keeps the dates reserved until it’s accepted.
            An agreed cancellation releases future dates; days already stayed
            remain in the calendar history.
          </p>
        )}
        {ended && (
          <p className={styles.policyNote}>
            This stay has ended. The owner can record an agreed correction to
            its dates or cancellation.
          </p>
        )}
        {booking.inquiry.pendingBookingChangeId && (
          <p role="status" className={styles.policyNote}>
            {agreed
              ? "Recording the agreed change replaces the current request."
              : "Resolve or withdraw the current request before proposing another change."}
          </p>
        )}
        <div className={styles.actions}>
          <Button
            variant="primary"
            disabled={
              busy ||
              reason.trim().length < 10 ||
              (!!booking.inquiry.pendingBookingChangeId && !agreed) ||
              (ended && !agreed) ||
              (booking.cannotMessage && !agreed)
            }
            onClick={submit}
          >
            {agreed ? "Record agreed change" : "Send change request"}
          </Button>
        </div>
      </div>
    </Widget>
  );
}

function ChangeRequests({
  booking,
  meId,
}: {
  booking: Booking;
  meId: Id<"users">;
}) {
  const i = booking.inquiry;
  const changes = usePaginatedQuery(
    api.bookings.changes,
    { id: i._id },
    { initialNumItems: 10 },
  );
  const decide = useMutation(api.bookings.decide);
  const { busy, run } = useRun();
  if (!changes.results.length) return null;
  return (
    <Widget title="Change requests">
      <div className="ds-task-list">
        {changes.results.map((change) => (
          <article className="ds-task-row" key={change._id}>
            <div>
              <Status
                tone={
                  change.status === "pending"
                    ? "caution"
                    : change.status === "accepted"
                      ? "positive"
                      : "neutral"
                }
              >
                {change.status === "pending"
                  ? "Waiting"
                  : change.status[0].toUpperCase() + change.status.slice(1)}
              </Status>
              <h3>
                {change.kind === "cancel"
                  ? "Cancellation"
                  : stayRange(change.moveIn!, change.moveOut!)}
              </h3>
              <p className={styles.quote}>{change.reason}</p>
              <p>
                {change.agreementRecorded
                  ? "Owner recorded an agreed change"
                  : `Requested by ${change.proposerId === meId ? "you" : booking.otherName}`}{" "}
                · {moment(change.createdAt)}
              </p>
              {change.status === "pending" &&
                i.pendingBookingChangeId === change._id && (
                  <div className={styles.actions}>
                    {change.proposerId === meId ? (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () =>
                              decide({ id: change._id, decision: "withdrawn" }),
                            "Request withdrawn",
                          )
                        }
                      >
                        Withdraw request
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="primary"
                          disabled={
                            busy ||
                            booking.cannotMessage ||
                            booking.calendarReserved === false
                          }
                          onClick={() =>
                            run(
                              () =>
                                decide({
                                  id: change._id,
                                  decision: "accepted",
                                }),
                              "Change accepted and calendar updated",
                            )
                          }
                        >
                          Accept change
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () =>
                                decide({
                                  id: change._id,
                                  decision: "declined",
                                }),
                              "Request declined; dates unchanged",
                            )
                          }
                        >
                          Decline
                        </Button>
                      </>
                    )}
                  </div>
                )}
            </div>
          </article>
        ))}
      </div>
      {changes.status === "CanLoadMore" && (
        <div className={styles.body}>
          <div>
            <Button variant="secondary" onClick={() => changes.loadMore(10)}>
              More requests
            </Button>
          </div>
        </div>
      )}
    </Widget>
  );
}

function Discuss({ booking }: { booking: Booking }) {
  const router = useRouter();
  const send = useMutation(api.bookings.message);
  const [message, setMessage] = useState("");
  const reference = useRef<string | null>(null);
  const { busy, run } = useRun();
  return (
    <Widget
      title={`Message ${booking.otherName}`}
      description="Opens the conversation in your inbox."
    >
      <div className={styles.body}>
        {booking.cannotMessage ? (
          <p className={styles.muted}>
            Messaging is unavailable between these accounts. The owner can still
            record agreed calendar changes; contact support if you can’t resolve
            the arrangement.
          </p>
        ) : (
          <>
            <textarea
              aria-label="Message"
              className="ds-input ds-textarea"
              maxLength={2000}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                reference.current = null;
              }}
            />
            <div className={styles.actions}>
              <Button
                variant="secondary"
                disabled={busy || !message.trim()}
                onClick={() =>
                  run(async () => {
                    reference.current ??= crypto.randomUUID();
                    const conv = await send({
                      id: booking.inquiry._id,
                      content: message,
                      clientRequestId: reference.current,
                    });
                    setMessage("");
                    reference.current = null;
                    router.push(`/dashboard/messages?conv=${conv}`);
                  }, "Message sent")
                }
              >
                Send message
              </Button>
            </div>
          </>
        )}
      </div>
    </Widget>
  );
}

function History({ booking, meId }: { booking: Booking; meId: Id<"users"> }) {
  const events = usePaginatedQuery(
    api.bookings.events,
    { id: booking.inquiry._id },
    { initialNumItems: 10 },
  );
  const retry = useMutation(api.bookings.retryNotice);
  const { busy, run } = useRun();
  return (
    <Widget title="History" description="Private to you and your stay partner.">
      {events.results.length ? (
        <ol className={styles.history}>
          {events.results.map((event, index) => (
            <li key={event._id} data-latest={index === 0 ? "" : undefined}>
              <span aria-hidden="true" />
              <div>
                <strong>
                  {event.actorId === meId
                    ? bookingEventActorTitle(
                        event.action,
                        booking.inquiry.origin,
                      )
                    : bookingEventTitle(event.action, booking.inquiry.origin)}
                </strong>
                <p>
                  {moment(event.createdAt)} ·{" "}
                  {stayRange(event.beforeMoveIn, event.beforeMoveOut)}
                  {(event.afterMoveIn !== event.beforeMoveIn ||
                    event.afterMoveOut !== event.beforeMoveOut) &&
                    ` → ${stayRange(event.afterMoveIn, event.afterMoveOut)}`}
                </p>
                <p>{event.reason}</p>
                {event.recipientId === meId &&
                  ["failed", "unconfigured"].includes(event.emailStatus) && (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => retry({ id: event._id }),
                          "Email retry queued",
                        )
                      }
                    >
                      Email not delivered · Retry
                    </Button>
                  )}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <div className={styles.body}>
          <p className={styles.muted}>
            {events.status === "LoadingFirstPage"
              ? "Loading history…"
              : "This older booking has no recorded history yet."}
          </p>
        </div>
      )}
      {events.status === "CanLoadMore" && (
        <div className={styles.body}>
          <div>
            <Button variant="secondary" onClick={() => events.loadMore(10)}>
              More history
            </Button>
          </div>
        </div>
      )}
    </Widget>
  );
}

function Repair({ booking }: { booking: Booking }) {
  const repair = useMutation(api.bookings.repairCalendar);
  const [note, setNote] = useState("");
  const { busy, run } = useRun();
  return (
    <Widget
      title="Repair the calendar entry"
      description="For a confirmed stay whose calendar reservation is missing or not linked. Conflicting dates need review first."
    >
      <div className={styles.body} id="repair-booking-calendar">
        <label className="ds-field">
          <span>Repair note</span>
          <textarea
            className="ds-input ds-textarea"
            minLength={10}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className={styles.actions}>
          <Button
            variant="secondary"
            disabled={busy || note.trim().length < 10}
            onClick={() =>
              run(
                () =>
                  repair({
                    id: booking.inquiry._id,
                    expectedRevision: booking.revision,
                    note,
                  }),
                "Calendar checked and repaired",
              )
            }
          >
            Repair calendar
          </Button>
        </div>
      </div>
    </Widget>
  );
}

export default function BookingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params),
    inquiryId = id as Id<"bookingInquiries">,
    { isAuthenticated } = useConvexAuth();
  const booking = useQuery(
      api.bookings.get,
      isAuthenticated ? { id: inquiryId } : "skip",
    ),
    me = useCurrentAccount();
  if (!booking || !me)
    return (
      <div className="ds-page">
        <Empty title="Opening this stay…" />
      </div>
    );
  const i = booking.inquiry,
    owner = booking.viewer === "owner",
    active = i.status === "accepted";
  const label =
    statusLabel(i.status, i.origin, booking.viewer) +
    (booking.phase ? ` · ${phaseLabel[booking.phase]}` : "");
  return (
    <div className="ds-page">
      <PageHeader
        eyebrow="Inquiries & stays"
        title={booking.title}
        description={`${booking.unitName ? `${booking.unitName} · ` : ""}${owner ? "Traveler" : "Owner"}: ${booking.otherName} · ${stayRange(i.moveIn, i.moveOut)}`}
        action={
          <ActionLink href="/dashboard/inquiries">
            <ArrowLeft size={14} />
            All inquiries
          </ActionLink>
        }
      />
      <div className={styles.headline}>
        <Status tone={statusTone(i.status)}>
          <MotionText text={label} />
        </Status>
        {i.status === "cancelled" && (
          <span className="ds-caption">
            Future dates released from{" "}
            {stayDate(i.cancelledEffectiveEnd ?? i.moveIn)}.
          </span>
        )}
        {active && booking.calendarReserved === true && (
          <span className="ds-caption">Dates reserved on the calendar</span>
        )}
      </div>
      {active && booking.calendarReserved === false && (
        <Widget
          title="This stay needs calendar repair"
          description="The agreed dates are recorded, but a matching calendar reservation could not be verified. Resolve this before requesting or accepting changes."
        >
          <div className={styles.body}>
            <p className={styles.muted}>
              {owner
                ? "Use “Repair the calendar entry” below."
                : "Ask the owner to review and repair the calendar entry."}
            </p>
          </div>
        </Widget>
      )}
      <div className={styles.layout}>
        <div className={styles.column}>
          <DecisionPanel booking={booking} />
          <ArrivalPanel booking={booking} />
          {(active || i.status === "pending" || i.status === "cancelled") && (
            <RentalSteps
              inquiryId={inquiryId}
              owner={owner}
              canRequest={["pending", "accepted"].includes(i.status)}
            />
          )}
          {active &&
            booking.calendarReserved === true &&
            (owner || i.moveOut > Date.now()) && (
              <ChangeForm
                key={booking.revision}
                booking={booking}
                owner={owner}
              />
            )}
          <ChangeRequests booking={booking} meId={me._id} />
          <History booking={booking} meId={me._id} />
        </div>
        <div className={styles.column}>
          <SummaryPanel booking={booking} />
          <Discuss booking={booking} />
          {booking.canReview && (
            <ActionLink href={`/dashboard/reviews?inquiry=${i._id}`}>
              Review this stay
            </ActionLink>
          )}
          {owner && active && <Repair booking={booking} />}
        </div>
      </div>
    </div>
  );
}
