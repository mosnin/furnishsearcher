import DashboardLayout from "@/app/dashboard/layout";
import LandlordHome from "@/app/dashboard/landlord/page";
import LandlordListingsPage from "@/app/dashboard/landlord/listings/page";
import NewListingPage from "@/app/dashboard/landlord/listings/new/page";
import EditListingPage from "@/app/dashboard/landlord/listings/[id]/edit/page";
import UnitsPage from "@/app/dashboard/landlord/listings/[id]/units/page";
import LocationPage from "@/app/dashboard/landlord/listings/[id]/location/page";
import AnalyticsPage from "@/app/dashboard/landlord/analytics/page";
import BillingPage from "@/app/dashboard/landlord/billing/page";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import home from "@/tests/fixtures/qa/D/shell-landlord-home.json";
import listings from "@/tests/fixtures/qa/G/landlord-listings.json";
import edit from "@/tests/fixtures/qa/G/listing-edit.json";
import editNoVideo from "@/tests/fixtures/qa/G/listing-edit-no-video.json";
import editVideoWaiting from "@/tests/fixtures/qa/G/listing-edit-video-waiting.json";
import analytics from "@/tests/fixtures/qa/G/landlord-analytics.json";
import responseRate from "@/tests/fixtures/qa/G/response-rate.json";
import billing from "@/tests/fixtures/qa/G/landlord-billing.json";
import units from "@/tests/fixtures/qa/G/listing-units.json";
import location from "@/tests/fixtures/qa/G/listing-location.json";
import type { QaScreen } from "./types";

// One promise per screen: React's `use()` needs a stable thenable.
const unitsParams = Promise.resolve({ id: units.listingId });
const locationParams = Promise.resolve({ id: location.listingId });
const UnitsScreen = () => <UnitsPage params={unitsParams} />;
const LocationScreen = () => <LocationPage params={locationParams} />;

const listingScreen = (
  id: string,
  title: string,
  listingId: string,
  section: "edit" | "units" | "location",
  fixture: QaScreen["fixtures"][number],
  Page: () => React.ReactNode,
): QaScreen => ({
  id,
  title,
  path: `/dashboard/landlord/listings/${listingId}/${section}`,
  params: { id: listingId },
  fixtures: [landlord, fixture],
  render: () => (
    <DashboardLayout>
      <Page />
    </DashboardLayout>
  ),
});

/** Area G - host listing management. */
export const screens: QaScreen[] = [
  {
    id: "g-landlord-home",
    title: "Property owner home",
    path: "/dashboard/landlord",
    fixtures: [landlord, home],
    render: () => (
      <DashboardLayout>
        <LandlordHome />
      </DashboardLayout>
    ),
  },
  {
    id: "g-landlord-listings",
    title: "Property owner listings",
    path: "/dashboard/landlord/listings",
    fixtures: [landlord, listings],
    render: () => (
      <DashboardLayout>
        <LandlordListingsPage />
      </DashboardLayout>
    ),
  },
  {
    id: "g-listing-new",
    title: "Add listing wizard",
    path: "/dashboard/landlord/listings/new",
    fixtures: [landlord],
    render: () => (
      <DashboardLayout>
        <NewListingPage />
      </DashboardLayout>
    ),
  },
  listingScreen(
    "g-listing-edit",
    "Edit listing with a ready video tour",
    edit.listingId,
    "edit",
    edit,
    EditListingPage,
  ),
  listingScreen(
    "g-listing-edit-no-video",
    "Edit listing without a video",
    editNoVideo.listingId,
    "edit",
    editNoVideo,
    EditListingPage,
  ),
  listingScreen(
    "g-listing-edit-video-waiting",
    "Edit listing with an unfinished video upload",
    editVideoWaiting.listingId,
    "edit",
    editVideoWaiting,
    EditListingPage,
  ),
  listingScreen(
    "g-listing-units",
    "Property units",
    units.listingId,
    "units",
    units,
    UnitsScreen,
  ),
  listingScreen(
    "g-listing-location",
    "Confirm map location",
    location.listingId,
    "location",
    location,
    LocationScreen,
  ),
  {
    id: "g-landlord-analytics",
    title: "Listing performance",
    path: "/dashboard/landlord/analytics",
    fixtures: [landlord, analytics],
    render: () => (
      <DashboardLayout>
        <AnalyticsPage />
      </DashboardLayout>
    ),
  },
  {
    // Pick a rental in "Property or unit" to see the response-rate widget
    // with a measured history (hand-written; the seed world has none).
    id: "g-landlord-analytics-response",
    title: "Listing performance, response rate",
    path: "/dashboard/landlord/analytics",
    fixtures: [landlord, analytics, responseRate],
    render: () => (
      <DashboardLayout>
        <AnalyticsPage />
      </DashboardLayout>
    ),
  },
  {
    id: "g-landlord-billing",
    title: "Billing",
    path: "/dashboard/landlord/billing",
    fixtures: [landlord, billing],
    render: () => (
      <DashboardLayout>
        <BillingPage />
      </DashboardLayout>
    ),
  },
];
