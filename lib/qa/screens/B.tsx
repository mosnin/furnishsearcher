import DashboardLayout from "@/app/dashboard/layout";
import AccountLayout from "@/app/account/layout";
import ListingLayout from "@/app/listings/layout";
import InquiriesPage from "@/app/dashboard/inquiries/page";
import BookingPage from "@/app/dashboard/inquiries/[id]/page";
import HostCalendarPage from "@/app/dashboard/landlord/calendar/page";
import AvailabilityPage from "@/app/dashboard/landlord/listings/[id]/availability/page";
import LandlordRequestsPage from "@/app/dashboard/landlord/requests/page";
import StaysPage from "@/app/account/stays/page";
import StayRequestPage from "@/app/listings/[id]/request/page";
import ListingDetailPage from "@/app/listings/[id]/page";
import listingDetail from "@/tests/fixtures/qa/F2/listing-detail.json";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import traveler2 from "@/tests/fixtures/qa/B/account-traveler2.json";
import inquiries from "@/tests/fixtures/qa/B/inquiries.json";
import inquiriesHost from "@/tests/fixtures/qa/B/inquiries-host.json";
import staysTraveler from "@/tests/fixtures/qa/B/stays-traveler.json";
import staysTraveler2 from "@/tests/fixtures/qa/B/stays-traveler2.json";
import offerTraveler from "@/tests/fixtures/qa/B/offer-traveler.json";
import offerHost from "@/tests/fixtures/qa/B/offer-host.json";
import stayConfirmed from "@/tests/fixtures/qa/B/stay-confirmed-traveler.json";
import requestHost from "@/tests/fixtures/qa/B/request-host.json";
import calendar from "@/tests/fixtures/qa/B/calendar.json";
import availability from "@/tests/fixtures/qa/B/availability.json";
import requestPage from "@/tests/fixtures/qa/B/request-page.json";
import landlordRequests from "@/tests/fixtures/qa/B/landlord-requests.json";
import stayPolicy from "@/tests/fixtures/qa/B/stay-policy.json";
import { PageHeader, Panel } from "@/components/ui-system/primitives";
import styles from "@/components/booking.module.css";
import { ListingStayPolicyFields } from "@/components/listing-stay-policy-fields";
import type { Id } from "@/convex/_generated/dataModel";
import type { QaScreen } from "./types";

/**
 * B fixtures were recorded at a fixed time (`clock`, see
 * tests/qa-fixtures-B.test.ts). Answer-by deadlines, "today" and phases are
 * computed from `Date.now()`, so these screens run the page clock from that
 * moment instead of the machine's. QA harness only.
 */
function pinClock(at: number) {
  const global = globalThis as typeof globalThis & {
    __qaRealNow?: () => number;
  };
  global.__qaRealNow ??= Date.now.bind(Date);
  const real = global.__qaRealNow;
  const offset = at - real();
  Date.now = () => real() + offset;
}

const detailParams = new Map<string, Promise<{ id: string }>>();
// One promise per id for the screen's lifetime: React's `use()` needs a stable thenable.
function params(id: string) {
  if (!detailParams.has(id)) detailParams.set(id, Promise.resolve({ id }));
  return detailParams.get(id)!;
}

function detailScreen(
  id: string,
  title: string,
  inquiryId: string,
  fixtures: QaScreen["fixtures"],
): QaScreen {
  return {
    id,
    title,
    path: `/dashboard/inquiries/${inquiryId}`,
    params: { id: inquiryId },
    fixtures,
    render: () => {
      pinClock(offerTraveler.clock);
      return (
        <DashboardLayout>
          <BookingPage params={params(inquiryId)} />
        </DashboardLayout>
      );
    },
  };
}

/** Area B - booking lifecycle and host calendar. */
export const screens: QaScreen[] = [
  {
    id: "b-inquiries-traveler",
    title: "Inquiries and stays, traveler view",
    path: "/dashboard/inquiries",
    fixtures: [tenant, inquiries],
    render: () => (
      <DashboardLayout>
        <InquiriesPage />
      </DashboardLayout>
    ),
  },
  {
    id: "b-inquiries-host",
    title: "Inquiries and stays, owner view with an offer and a request",
    path: "/dashboard/inquiries",
    fixtures: [landlord, inquiriesHost],
    render: () => {
      pinClock(inquiriesHost.clock);
      return (
        <DashboardLayout>
          <InquiriesPage />
        </DashboardLayout>
      );
    },
  },
  detailScreen(
    "b-offer-traveler",
    "Special offer, traveler view",
    offerTraveler.inquiryId,
    [traveler2, offerTraveler],
  ),
  detailScreen(
    "b-offer-host",
    "Special offer, owner view",
    offerHost.inquiryId,
    [landlord, offerHost],
  ),
  detailScreen(
    "b-request-host",
    "Stay request awaiting the owner",
    requestHost.inquiryId,
    [landlord, requestHost],
  ),
  detailScreen(
    "b-stay-confirmed-traveler",
    "Confirmed stay with address and check-in, traveler view",
    stayConfirmed.inquiryId,
    [tenant, stayConfirmed],
  ),
  {
    id: "b-host-calendar",
    title: "Host calendar",
    path: "/dashboard/landlord/calendar",
    fixtures: [landlord, calendar],
    render: () => {
      pinClock(calendar.clock);
      return (
        <DashboardLayout>
          <HostCalendarPage />
        </DashboardLayout>
      );
    },
  },
  {
    id: "b-availability",
    title: "Rental availability with calendar export",
    path: `/dashboard/landlord/listings/${availability.listingId}/availability`,
    params: { id: availability.listingId },
    fixtures: [landlord, availability],
    render: () => {
      pinClock(availability.clock);
      return (
        <DashboardLayout>
          <AvailabilityPage params={params(availability.listingId)} />
        </DashboardLayout>
      );
    },
  },
  {
    id: "b-landlord-requests",
    title: "Traveler housing requests, owner inbox",
    path: "/dashboard/landlord/requests",
    fixtures: [landlord, landlordRequests],
    render: () => {
      pinClock(landlordRequests.clock);
      return (
        <DashboardLayout>
          <LandlordRequestsPage />
        </DashboardLayout>
      );
    },
  },
  {
    id: "b-account-stays",
    title: "Your stays, traveler account",
    path: "/account/stays",
    fixtures: [tenant, staysTraveler],
    render: () => {
      pinClock(staysTraveler.clock);
      return (
        <AccountLayout>
          <StaysPage />
        </AccountLayout>
      );
    },
  },
  {
    id: "b-account-stays-offer",
    title: "Your stays with a special offer and a pending request",
    path: "/account/stays",
    fixtures: [traveler2, staysTraveler2],
    render: () => {
      pinClock(staysTraveler2.clock);
      return (
        <AccountLayout>
          <StaysPage />
        </AccountLayout>
      );
    },
  },
  {
    // The listing editor (area G) mounts these fields; shown here on their own.
    id: "b-stay-policy-fields",
    title: "Stay policy fields for the listing editor",
    path: `/dashboard/landlord/listings/${stayPolicy.listingId}/edit`,
    fixtures: [landlord, stayPolicy],
    render: () => (
      <DashboardLayout>
        <div className="ds-page">
          <PageHeader
            eyebrow="Listing editor"
            title="Sunlit South Congress loft"
          />
          <Panel>
            <div className={styles.body}>
              <ListingStayPolicyFields
                listingId={stayPolicy.listingId as Id<"listings">}
              />
            </div>
          </Panel>
        </div>
      </DashboardLayout>
    ),
  },
  {
    id: "b-stay-request",
    title: "Stay request page",
    path: `/listings/${requestPage.listingId}/request?moveIn=2027-02-01&moveOut=2027-05-01&occupants=1`,
    params: { id: requestPage.listingId },
    fixtures: [tenant, requestPage],
    render: () => {
      pinClock(requestPage.clock);
      return (
        <ListingLayout>
          <StayRequestPage params={params(requestPage.listingId)} />
        </ListingLayout>
      );
    },
  },
  {
    id: "b-stay-request-loading",
    title: "Stay request page while the rental loads",
    path: `/listings/${requestPage.listingId}/request`,
    params: { id: requestPage.listingId },
    fixtures: [tenant, { results: { "listings:getById": { $loading: true } } }],
    render: () => (
      <ListingLayout>
        <StayRequestPage params={params(requestPage.listingId)} />
      </ListingLayout>
    ),
  },
  {
    // The availability calendar is B's; the property page (F2) shows it read-only.
    id: "b-public-availability",
    title: "Availability calendar on the property page",
    path: `/listings/${listingDetail.listingId}#availability`,
    params: { id: listingDetail.listingId },
    fixtures: [
      tenant,
      listingDetail,
      {
        results: {
          "availability:getByListing":
            availability.results["availability:getByListing"],
        },
      },
    ],
    render: () => {
      pinClock(availability.clock);
      return (
        <ListingLayout>
          <ListingDetailPage params={params(listingDetail.listingId)} />
        </ListingLayout>
      );
    },
  },
];
