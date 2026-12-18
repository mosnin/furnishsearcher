"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { ConversationList, type InboxFilter } from "@/components/messaging/conversation-list";
import { MessageThread } from "@/components/messaging/message-thread";
import { BookingContextBar, ThreadHeader } from "@/components/messaging/thread-header";
import { Composer } from "@/components/messaging/composer";
import { QuickRepliesPanel, type QuickReply } from "@/components/messaging/quick-replies";
import { SpecialOfferForm } from "@/components/messaging/special-offer-dialog";
import { NewConversationView } from "@/components/messaging/new-conversation";
import type { ConversationLite, MessageLite } from "@/components/messaging/types";
import { BookingCard } from "@/components/bookings/booking-card";
import { RequestCard } from "@/components/bookings/request-card";
import { BookingActionBar, type RunAction } from "@/components/bookings/booking-action-bar";
import { BookingDetailView, type BookingDetailData } from "@/components/bookings/booking-detail";
import { StatusTimeline } from "@/components/bookings/status-timeline";
import { TripList } from "@/components/bookings/trips-view";
import { ReservationList } from "@/components/bookings/reservations-view";
import { EmptyState } from "@/components/bookings/empty-state";
import { PageHeader } from "@/components/bookings/page-header";
import { BookingListSkeleton } from "@/components/bookings/booking-list-skeleton";
import type { BookingLite, BookingStatus, PublicUserLite } from "@/components/bookings/types";
import { GuestReviewFields } from "@/components/reviews/guest-review-form";
import { HostReviewFields } from "@/components/reviews/host-review-form";
import { PendingReviewsList } from "@/components/reviews/pending-reviews";
import { NotificationListView, type NotificationItem } from "@/components/notifications/notification-list";
import { InboxSkeleton } from "@/components/messaging/inbox-skeleton";
import { Inbox as InboxIcon } from "lucide-react";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;

function utcDay(offsetDays: number) {
  const n = new Date();
  return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) + offsetDays * DAY;
}

// Remote fixture photos are not reachable in the sandbox; null renders the placeholder.
const PHOTO_A: string | null = null;
const PHOTO_B: string | null = null;

const host: PublicUserLite = { _id: "u_host", name: "Dana", city: "Denver", state: "CO", createdAt: Date.now() - 400 * DAY, identityVerified: true, responseRate: 0.96, responseTimeHours: 2 };
const guest: PublicUserLite = { _id: "u_guest", name: "Jordan Lee", occupation: "Travel nurse (ICU)", city: "Austin", state: "TX", createdAt: Date.now() - 200 * DAY, phoneVerified: true };
const guest2: PublicUserLite = { _id: "u_guest2", name: "Sam", occupation: "Software engineer", createdAt: Date.now() - 30 * DAY };

const listingA = { _id: "l_a", title: "Sunny 1BR near Rose Medical Center", city: "Denver", state: "CO", photo: PHOTO_A, price: 2400, propertyType: "Apartment" };
const listingB = { _id: "l_b", title: "Quiet cabin with mountain views and a long title that wraps", city: "Evergreen", state: "CO", photo: PHOTO_B, price: 3100, propertyType: "Cabin" };

function booking(id: string, status: BookingStatus, over: Partial<BookingLite> = {}): BookingLite {
  return {
    _id: id,
    status,
    checkIn: utcDay(21),
    checkOut: utcDay(112),
    guests: 1,
    pets: false,
    monthlyRate: 2400,
    cleaningFee: 150,
    securityDeposit: 1000,
    totalEstimate: Math.round(2400 * (91 / 30)) + 150,
    message: "Hi Dana! I start a 13-week contract at Rose Medical in a few weeks. I'm quiet, tidy and don't smoke.",
    createdAt: Date.now() - 5 * HOUR,
    conversationId: "c_1",
    listing: listingA,
    host,
    guest,
    actions: [],
    ...over,
  };
}

const conversations: ConversationLite[] = [
  {
    _id: "c_1",
    listingId: "l_a",
    myRole: "host",
    lastMessage: "That works for me. Is street parking easy to find?",
    lastMessageAt: Date.now() - 12 * MIN,
    lastSenderId: "u_guest",
    unread: true,
    archived: false,
    listing: listingA,
    otherUser: guest,
    activeBooking: { _id: "b_req", status: "requested", checkIn: utcDay(21), checkOut: utcDay(112), monthlyRate: 2400, totalEstimate: 7430, expiresAt: Date.now() + 43 * HOUR },
  },
  {
    _id: "c_2",
    listingId: "l_b",
    myRole: "guest",
    lastMessage: "Special offer: Jan 10 – Apr 10 at $2,900/month",
    lastMessageAt: Date.now() - 26 * HOUR,
    lastSenderId: "u_host",
    unread: false,
    archived: false,
    listing: listingB,
    otherUser: host,
    activeBooking: { _id: "b_off", status: "offered", checkIn: utcDay(30), checkOut: utcDay(120), monthlyRate: 2900, totalEstimate: 8700, expiresAt: Date.now() + 5 * HOUR },
  },
  {
    _id: "c_3",
    listingId: "l_a",
    myRole: "host",
    lastMessage: "Thanks for a great stay!",
    lastMessageAt: Date.now() - 9 * DAY,
    lastSenderId: "u_host",
    unread: false,
    archived: false,
    listing: listingA,
    otherUser: guest2,
    activeBooking: null,
  },
];

const t0 = Date.now() - DAY - 3 * HOUR;
const messages: MessageLite[] = [
  { _id: "m1", senderId: "u_guest", content: "Hi Dana! Is the 1BR available from mid-January for 3 months?", createdAt: t0, read: true, kind: "text", mine: false },
  { _id: "m2", senderId: "u_guest", content: "I'm a travel nurse starting at Rose Medical.", createdAt: t0 + MIN, read: true, kind: "text", mine: false },
  { _id: "m3", senderId: "u_host", content: "Hi Jordan, yes it is! Utilities and Wi-Fi are included.", createdAt: t0 + 40 * MIN, read: true, kind: "text", mine: true },
  {
    _id: "m4",
    senderId: "u_guest",
    content: "Booking request: 2027-01-08 to 2027-04-09 for 1 guest.\n\nLooking forward to it!",
    createdAt: Date.now() - 5 * HOUR,
    read: true,
    kind: "system",
    bookingId: "b_req",
    mine: false,
  },
  { _id: "m5", senderId: "u_host", content: "Got it, reviewing now.", createdAt: Date.now() - 20 * MIN, read: true, kind: "text", mine: true },
  { _id: "m6", senderId: "u_guest", content: "That works for me. Is street parking easy to find?", createdAt: Date.now() - 12 * MIN, read: false, kind: "text", mine: false },
  { _id: "m7", senderId: "u_host", content: "There's a reserved spot behind the building.", createdAt: Date.now(), read: false, kind: "text", mine: true, pending: true },
  { _id: "m8", senderId: "u_host", content: "I'll send the gate code once you confirm.", createdAt: Date.now(), read: false, kind: "text", mine: true, failed: true },
];

const quickReplies: QuickReply[] = [
  { _id: "q1", title: "Availability", body: "Thanks for reaching out! Those dates are open. Send a booking request and I'll confirm within a few hours." },
  { _id: "q2", title: "Parking", body: "There's one reserved spot behind the building, included in the rent." },
];

const notifications: NotificationItem[] = [
  { _id: "n1", type: "booking_requested", title: "New booking request", body: "Jordan Lee requested Jan 8 – Apr 9", link: "/dashboard/bookings/b_req", read: false, createdAt: Date.now() - 5 * HOUR },
  { _id: "n2", type: "message", title: "New message from Jordan", body: "That works for me. Is street parking easy to find?", link: "/dashboard/messages?conv=c_1", read: false, createdAt: Date.now() - 12 * MIN },
  { _id: "n3", type: "booking_offered", title: "Special offer for Quiet cabin", body: "Jan 10 – Apr 10 at $2,900/month", link: "/dashboard/bookings/b_off", read: true, createdAt: Date.now() - 26 * HOUR },
  { _id: "n4", type: "review_requested", title: "How was your stay?", body: "Leave a review within 14 days.", link: "/dashboard/trips", read: true, createdAt: Date.now() - 3 * DAY },
  { _id: "n5", type: "listing_approved", title: "Your listing is live", read: true, createdAt: Date.now() - 3 * DAY - 2 * HOUR },
];

const noop: RunAction = async (a) => {
  toast.success(`Fixture: ${a}`);
  return true;
};

const detail: BookingDetailData = {
  ...booking("b_conf", "confirmed", { confirmedAt: Date.now() - 2 * DAY, respondedAt: Date.now() - 3 * DAY, createdAt: Date.now() - 4 * DAY, hostNote: "Welcome! Keys are in the lockbox." }),
  myRole: "guest",
  address: { address: "1450 Example St, Apt 3", city: "Denver", state: "CO", zip: "80220" },
  checkInInstructions: "Lockbox on the side door. Code arrives the morning of check-in.",
  houseRules: "No smoking. Quiet hours 10pm–7am.",
  cancellationPolicy: "moderate",
  otherUser: host,
  actions: ["cancel"],
};

const subscribeNoop = () => () => undefined;

/** Time-relative fixtures are built once per mount, outside render. */
function makeFixtures() {
  const now = Date.now();
  return {
    requested: booking("b_req", "requested", { expiresAt: now + 43 * HOUR, actions: ["accept", "decline"], pets: true, guests: 2 }),
    requested2: booking("b_r2", "requested", { listing: listingB, expiresAt: now + 30 * HOUR, actions: ["withdraw"] }),
    offered: booking("b_off", "offered", { listing: listingB, monthlyRate: 2900, expiresAt: now + 5 * HOUR, actions: ["confirm", "cancel"], respondedAt: now - 5 * HOUR, createdAt: now - 5 * HOUR }),
    active: booking("b_act", "active", { checkIn: utcDay(-20), checkOut: utcDay(70), confirmedAt: now - 30 * DAY, respondedAt: now - 31 * DAY, createdAt: now - 32 * DAY, guest: guest2 }),
    completed: booking("b_done", "completed", { checkIn: utcDay(-120), checkOut: utcDay(-5), actions: ["review"], listing: listingB, confirmedAt: now - 130 * DAY, respondedAt: now - 131 * DAY, createdAt: now - 132 * DAY }),
    cancelled: booking("b_can", "cancelled", { cancelReason: "Contract was moved to another city.", cancelledBy: "guest", respondedAt: now - 10 * DAY, createdAt: now - 11 * DAY }),
    pendingReviews: [
      { bookingId: "b_done", role: "guest" as const, checkIn: utcDay(-120), checkOut: utcDay(-5), reviewWindowEndsAt: now + 9 * DAY, listing: listingB, otherUser: host },
      { bookingId: "b_done2", role: "host" as const, checkIn: utcDay(-90), checkOut: utcDay(-3), reviewWindowEndsAt: now + 11 * DAY, listing: listingA, otherUser: guest2 },
    ],
  };
}

function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={["min-w-0", className].filter(Boolean).join(" ")}>
      <h2 className="mb-3 border-b border-border pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function MessagingGallery() {
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [filter, setFilter] = useState<InboxFilter>("inbox");
  const [draft, setDraft] = useState("");
  const [newDraft, setNewDraft] = useState("");
  const [fx] = useState(makeFixtures);
  if (!mounted) return null;
  const { requested, offered, active, completed, cancelled, requested2, pendingReviews } = fx;

  return (
    <div className="mx-auto max-w-6xl space-y-12 bg-background px-4 py-8 sm:px-6">
      <PageHeader title="Gallery: messaging & bookings" description="Fixture props only. No Convex calls." />

      <Block title="Inbox (list + thread)">
        <div className="flex h-[640px] overflow-hidden rounded-xl border border-border shadow-sm">
          <ConversationList conversations={conversations} selectedId="c_1" filter={filter} onFilterChange={setFilter} hrefFor={() => "#"} className="hidden w-80 border-r border-border md:flex" />
          <div className="flex min-w-0 flex-1 flex-col">
            <ThreadHeader conversation={conversations[0]} realtime online typing={false} onBack={() => undefined} menu={null} />
            <BookingContextBar conversation={conversations[0]} />
            <MessageThread messages={messages} otherUser={guest} otherTyping canLoadOlder onLoadOlder={() => undefined} onRetry={() => undefined} onReport={() => undefined} />
            <Composer value={draft} onChange={setDraft} onSend={() => setDraft("")} />
          </div>
        </div>
      </Block>

      <div className="grid gap-8 lg:grid-cols-2">
        <Block title="Conversation list (mobile width)">
          <div className="h-[520px] max-w-sm overflow-hidden rounded-xl border border-border">
            <ConversationList conversations={conversations} selectedId={null} filter="inbox" onFilterChange={() => undefined} hrefFor={() => "#"} />
          </div>
        </Block>
        <Block title="Conversation list: loading / empty">
          <div className="grid gap-3 sm:h-[520px] sm:grid-cols-2 [&>div]:h-[520px]">
            <div className="overflow-hidden rounded-xl border border-border">
              <ConversationList conversations={undefined} selectedId={null} filter="inbox" onFilterChange={() => undefined} />
            </div>
            <div className="overflow-hidden rounded-xl border border-border">
              <ConversationList conversations={[]} selectedId={null} filter="inbox" onFilterChange={() => undefined} />
            </div>
          </div>
        </Block>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <Block title="New conversation (?listing=)">
          <div className="h-[560px] overflow-hidden rounded-xl border border-border">
            <NewConversationView
              listing={{ ...listingA, hostName: "Dana" }}
              draft={newDraft}
              onDraft={setNewDraft}
              onSend={() => setNewDraft("")}
              sending={false}
            />
          </div>
        </Block>
        <div className="space-y-8">
          <Block title="Quick replies (host)">
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <QuickRepliesPanel replies={quickReplies} onInsert={(b) => toast(b)} onSave={async () => true} onRemove={async () => true} />
            </div>
          </Block>
          <Block title="Special offer">
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <SpecialOfferForm defaultRate={2400} guestName="Jordan" onSubmit={async () => true} onCancel={() => undefined} />
            </div>
          </Block>
        </div>
      </div>

      <Block title="Booking request (host)">
        <RequestCard
          booking={requested}
          reputation={{ count: 3, average: 4.7, wouldHostAgainRate: 1 }}
          actions={<BookingActionBar actions={requested.actions} role="host" run={noop} only={["accept", "decline"]} />}
        />
      </Block>

      <Block title="Trips (guest)">
        <TripList
          tab="pending"
          trips={[offered, requested2, completed]}
          renderItem={(b) => (
            <BookingCard booking={b} role="guest" actions={<BookingActionBar compact actions={b.actions} role="guest" run={noop} only={["confirm", "withdraw", "review"]} onReview={() => undefined} />} />
          )}
        />
      </Block>

      <div className="grid gap-8 lg:grid-cols-2">
        <Block title="Reservations: active + cancelled (host)">
          <ReservationList tab="active" items={[active, cancelled]} renderItem={(b) => <BookingCard booking={b} role="host" />} />
        </Block>
        <Block title="Empty / loading">
          <div className="space-y-4">
            <ReservationList tab="requests" items={[]} />
            <EmptyState icon={InboxIcon} title="No requests right now" description="New booking requests appear here." />
            <BookingListSkeleton rows={1} />
          </div>
        </Block>
      </div>

      <Block title="Status timeline variants">
        <div className="space-y-6 rounded-xl border border-border bg-card p-5 shadow-sm">
          <StatusTimeline booking={requested} />
          <StatusTimeline booking={offered} />
          <StatusTimeline booking={active} />
          <StatusTimeline booking={completed} />
          <StatusTimeline booking={cancelled} />
        </div>
      </Block>

      <Block title="Booking detail (guest, confirmed)">
        <div className="overflow-hidden rounded-xl border border-border bg-background">
          <BookingDetailView booking={detail} actions={<BookingActionBar actions={detail.actions} role="guest" run={noop} />} />
        </div>
      </Block>

      <Block title="Pending reviews prompt">
        <PendingReviewsList
          items={pendingReviews}
          onReview={() => undefined}
        />
      </Block>

      <div className="grid gap-8 lg:grid-cols-2">
        <Block title="Guest review form">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <GuestReviewFields listingTitle="Quiet cabin" onSubmit={async () => true} onCancel={() => undefined} />
          </div>
        </Block>
        <Block title="Host review form">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <HostReviewFields guestName="Sam" onSubmit={async () => true} onCancel={() => undefined} />
          </div>
        </Block>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <Block title="Notifications (full)">
          <NotificationListView items={notifications} canLoadMore onOpen={() => undefined} onMarkRead={() => undefined} onMarkAllRead={() => undefined} />
        </Block>
        <Block title="Notifications (compact, for navbar bell)">
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
            <NotificationListView compact items={notifications} onOpen={() => undefined} onMarkRead={() => undefined} onMarkAllRead={() => undefined} />
          </div>
          <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card shadow-md">
            <NotificationListView compact items={[]} onOpen={() => undefined} onMarkRead={() => undefined} onMarkAllRead={() => undefined} />
          </div>
        </Block>
      </div>

      <Block title="Inbox route skeleton">
        <div className="h-[480px] overflow-hidden rounded-xl border border-border [&>div]:h-full">
          <InboxSkeleton />
        </div>
      </Block>
    </div>
  );
}
