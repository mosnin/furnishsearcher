"use client";
import { ProfileAvatar } from "@/components/profile-avatar";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useConvex, useMutation, usePaginatedQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import {
  CalendarCheck,
  CalendarX,
  CalendarDots,
  Check,
  Checks,
  ClipboardText,
  Clock,
  FileText,
  Tag,
} from "@/components/icons";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { formatStayDate } from "@/lib/utils";
import { Button } from "@/components/ui-system/primitives";
import { ReportDialog } from "@/components/report-dialog";

export type Conversation = FunctionReturnType<
  typeof api.inbox.list
>["page"][number];
export type ThreadEvent = FunctionReturnType<
  typeof api.messages.threadEvents
>[number];

const sameDay = (a: number, b: number) =>
  new Date(a).toDateString() === new Date(b).toDateString();
const time = (at: number) =>
  new Date(at).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

export function Avatar({ name, src }: { name?: string; src?: string }) {
  return (
    <ProfileAvatar name={name || "Getaway member"} src={src} className="ds-avatar" aria-hidden />
  );
}

export function ConversationItem({
  conv,
  selected,
  userId,
  onClick,
}: {
  conv: Conversation;
  selected: boolean;
  userId: Id<"users">;
  onClick: () => void;
}) {
  const unread =
    conv.tenantId === userId ? !conv.tenantRead : !conv.landlordRead;
  const name = conv.otherUser?.name ?? "Deleted account";
  return (
    <button
      type="button"
      onClick={onClick}
      className="ds-conversation"
      aria-current={selected ? "true" : undefined}
      data-unread={unread}
    >
      <Avatar name={conv.otherUser?.name} src={conv.otherUser?.avatar} />
      <div>
        <div className="ds-conversation-top">
          <strong>
            {unread && <span className="ds-unread-dot" aria-hidden="true" />}
            {unread && <span className="sr-only">Unread: </span>}
            {name}
          </strong>
          <time dateTime={new Date(conv.lastMessageAt).toISOString()}>
            {sameDay(conv.lastMessageAt, Date.now())
              ? time(conv.lastMessageAt)
              : new Date(conv.lastMessageAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
          </time>
        </div>
        <p>{conv.listing?.title ?? "Unavailable property"}</p>
        <p>{conv.lastMessage}</p>
      </div>
    </button>
  );
}

export function MessageBubble({
  message,
  mine,
  focused,
}: {
  message: Doc<"messages">;
  mine: boolean;
  focused?: boolean;
}) {
  const convex = useConvex(),
    router = useRouter();
  const [openingOffer, setOpeningOffer] = useState(false);
  async function openOffer() {
    setOpeningOffer(true);
    try {
      const offer = await convex.query(api.housingRequests.offerLink, {
        messageId: message._id,
      });
      if (!offer) {
        toast.error("This offered rental is no longer available to view.");
        return;
      }
      const params = new URLSearchParams({
        moveIn: new Date(offer.moveIn).toISOString().slice(0, 10),
        moveOut: new Date(offer.moveOut).toISOString().slice(0, 10),
      });
      router.push(`/listings/${offer.listingId}?${params}`);
    } catch {
      toast.error("Unable to open this offer. Please try again.");
    } finally {
      setOpeningOffer(false);
    }
  }
  const showReceipt =
    mine && (message.origin === "inbox" || message.origin === "email");
  return (
    <div
      className="ds-thread-row"
      data-from={mine ? "me" : "them"}
      data-focus={focused ? "true" : undefined}
      aria-label={focused ? "Search match" : undefined}
    >
      <div className="ds-bubble">
        <p>{message.content}</p>
        {message.origin === "housing_request" && message.housingRequestId && (
          <button
            type="button"
            disabled={openingOffer}
            onClick={() => void openOffer()}
            className="ds-bubble-action"
          >
            {openingOffer ? "Opening rental…" : "View offered rental"}
          </button>
        )}
        {message.origin === "email" && (
          <small>
            Sent by email
            {message.emailAttachmentsOmitted
              ? " · Images and attachments not included"
              : ""}
          </small>
        )}
      </div>
      <div className="ds-bubble-meta">
        <time dateTime={new Date(message.createdAt).toISOString()}>
          {time(message.createdAt)}
        </time>
        {showReceipt && (
          <span
            title={
              message.read
                ? "Recipient opened the conversation"
                : "Saved in the recipient's inbox"
            }
          >
            {message.read ? (
              <Checks size={13} aria-hidden="true" />
            ) : (
              <Check size={13} aria-hidden="true" />
            )}
            {message.read ? "Read" : "Sent"}
          </span>
        )}
        {!mine && <ReportDialog messageId={message._id} />}
      </div>
    </div>
  );
}

export function PendingBubble({ content }: { content: string }) {
  return (
    <div className="ds-thread-row" data-from="me" data-pending="true">
      <div className="ds-bubble" role="status">
        <p>{content}</p>
      </div>
      <div className="ds-bubble-meta">
        <span>
          <Clock size={12} aria-hidden="true" />
          Sending…
        </span>
      </div>
    </div>
  );
}

const ACTIONS: Record<
  ThreadEvent["action"],
  { text: (actor: string) => string; icon: typeof Tag; note?: boolean }
> = {
  inquiry_created: { text: (a) => `${a} requested a stay`, icon: CalendarDots },
  confirmed: { text: (a) => `${a} confirmed the stay`, icon: CalendarCheck },
  declined: { text: (a) => `${a} declined the stay request`, icon: CalendarX },
  withdrawn: { text: (a) => `${a} withdrew the stay request`, icon: CalendarX },
  change_requested: {
    text: (a) => `${a} proposed a change to the stay`,
    icon: CalendarDots,
    note: true,
  },
  change_declined: {
    text: (a) => `${a} declined the proposed change`,
    icon: CalendarX,
    note: true,
  },
  change_withdrawn: {
    text: (a) => `${a} withdrew the proposed change`,
    icon: CalendarX,
    note: true,
  },
  dates_changed: {
    text: () => "The stay dates changed",
    icon: CalendarCheck,
    note: true,
  },
  cancelled: { text: () => "The stay was cancelled", icon: CalendarX, note: true },
  calendar_repaired: {
    text: (a) => `${a} restored the calendar hold`,
    icon: CalendarCheck,
    note: true,
  },
  rental_tool_requested: {
    text: (a) => `${a} requested a rental step`,
    icon: ClipboardText,
  },
  rental_tool_received: {
    text: (a) => `${a} marked a rental step as received`,
    icon: ClipboardText,
  },
  rental_tool_owner_update: {
    text: (a) => `${a} updated a rental step`,
    icon: ClipboardText,
  },
  document_shared: { text: (a) => `${a} shared a document`, icon: FileText },
  document_received: {
    text: (a) => `${a} acknowledged a document`,
    icon: FileText,
  },
  document_unshared: {
    text: (a) => `${a} withdrew a shared document`,
    icon: FileText,
  },
  offer_sent: { text: (a) => `${a} sent an offer`, icon: Tag },
  offer_accepted: { text: (a) => `${a} accepted the offer`, icon: Tag },
  offer_declined: { text: (a) => `${a} declined the offer`, icon: Tag },
  expired: { text: () => "The stay request expired", icon: Clock },
};

/** One booking event, inline in the thread. Read from bookingEvents, never a message. */
export function ThreadEventRow({
  event,
  otherName,
}: {
  event: ThreadEvent;
  otherName: string;
}) {
  const spec = ACTIONS[event.action];
  const Icon = spec.icon;
  const dates = `${formatStayDate(event.afterMoveIn)} – ${formatStayDate(event.afterMoveOut)}`;
  return (
    <div className="ds-thread-event" role="note">
      <Icon size={16} aria-hidden="true" />
      <div>
        <strong>{spec.text(event.mine ? "You" : otherName)}</strong>
        <small>
          {dates} · {time(event.createdAt)}
        </small>
        {spec.note && event.reason.trim() && <q>{event.reason}</q>}
      </div>
      <Link className="ds-link" href={`/dashboard/inquiries/${event.inquiryId}`}>
        View stay
      </Link>
    </div>
  );
}

export function BlockedUsers() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.messages.blockedUsers,
    {},
    { initialNumItems: 20 },
  );
  const unblock = useMutation(api.messages.unblockUser);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="ds-inbox-note">
        Messaging stays paused until you unblock. Any block set by the other
        person still applies.
      </p>
      {results.map((user) => (
        <div key={user.userId} className="ds-blocked-row">
          <Avatar name={user.name} />
          <span>{user.name}</span>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm(`Unblock ${user.name}?`)) return;
              setBusy(true);
              try {
                await unblock({ userId: user.userId });
              } catch {
                toast.error("Unable to unblock this person.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Unblock
          </Button>
        </div>
      ))}
      {status === "CanLoadMore" && (
        <div className="ds-inbox-more">
          <Button variant="secondary" onClick={() => loadMore(20)}>
            More blocked people
          </Button>
        </div>
      )}
      {status === "LoadingFirstPage" && (
        <p className="ds-inbox-note" role="status">
          Loading blocked people…
        </p>
      )}
    </div>
  );
}
