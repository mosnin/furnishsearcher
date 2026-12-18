import DashboardLayout from "@/app/dashboard/layout";
import MessagesPage from "@/app/dashboard/messages/page";
import MessagesLoading from "@/app/dashboard/messages/loading";
import ListingLayout from "@/app/listings/layout";
import ListingClient from "@/app/listings/[id]/listing-client";
import { ContactModal } from "@/components/contact-modal";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import inbox from "@/tests/fixtures/qa/C/inbox.json";
import inboxEmpty from "@/tests/fixtures/qa/C/inbox-empty.json";
import threadLandlord from "@/tests/fixtures/qa/C/thread-landlord.json";
import threadTenant from "@/tests/fixtures/qa/C/thread-tenant.json";
import pendingRequest from "@/tests/fixtures/qa/C/thread-pending-request.json";
import detail from "@/tests/fixtures/qa/F2/listing-detail.json";
import type { Id } from "@/convex/_generated/dataModel";
import type { QaScreen } from "./types";

const conv = threadLandlord.conversationId;
const listingId = detail.listingId;
const owner = detail.results["listings:getById"] as {
  landlordId: string;
  landlord?: { name?: string } | null;
};

/**
 * Area C - messaging and realtime. Realtime is off in QA (no ABLY_API_KEY), so
 * these screens also show that no typing or presence UI renders without it.
 */
export const screens: QaScreen[] = [
  {
    id: "c-inbox-landlord",
    title: "Messages inbox, property owner",
    path: "/dashboard/messages",
    fixtures: [landlord, inbox],
    render: () => (
      <DashboardLayout>
        <MessagesPage />
      </DashboardLayout>
    ),
  },
  {
    id: "c-thread-landlord",
    title: "Open thread with a confirmed stay, property owner",
    path: `/dashboard/messages?conv=${conv}`,
    fixtures: [landlord, threadLandlord],
    render: () => (
      <DashboardLayout>
        <MessagesPage />
      </DashboardLayout>
    ),
  },
  {
    // Hand-written: the seeded loft request is already confirmed. The special
    // offer dialog starts from this pending request's dates (Feb 1 to May 3).
    id: "c-thread-landlord-request",
    title: "Open thread with a pending stay request, property owner",
    path: `/dashboard/messages?conv=${conv}`,
    fixtures: [landlord, threadLandlord, pendingRequest],
    render: () => (
      <DashboardLayout>
        <MessagesPage />
      </DashboardLayout>
    ),
  },
  {
    id: "c-thread-tenant",
    title: "Open thread with a confirmed stay, traveler",
    path: `/dashboard/messages?conv=${conv}`,
    fixtures: [tenant, threadTenant],
    render: () => (
      <DashboardLayout>
        <MessagesPage />
      </DashboardLayout>
    ),
  },
  {
    id: "c-inbox-empty",
    title: "Empty inbox, traveler",
    path: "/dashboard/messages",
    fixtures: [tenant, inboxEmpty],
    render: () => (
      <DashboardLayout>
        <MessagesPage />
      </DashboardLayout>
    ),
  },
  {
    id: "c-inbox-loading",
    title: "Inbox loading state",
    path: "/dashboard/messages",
    fixtures: [landlord],
    render: () => (
      <DashboardLayout>
        <MessagesLoading />
      </DashboardLayout>
    ),
  },
  {
    id: "c-contact-dialog",
    title: "Message the owner from a listing, traveler",
    path: `/listings/${listingId}`,
    params: { id: listingId },
    fixtures: [tenant, detail],
    render: () => (
      <ListingLayout>
        <ListingClient id={listingId} />
        <ContactModal
          listingId={listingId as Id<"listings">}
          landlordId={owner.landlordId as Id<"users">}
          landlordName={owner.landlord?.name ?? "Maya Chen"}
          isOpen
          onClose={() => undefined}
        />
      </ListingLayout>
    ),
  },
];
