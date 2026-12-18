import DashboardLayout from "@/app/dashboard/layout";
import LandlordHome from "@/app/dashboard/landlord/page";
import NotificationsPage from "@/app/dashboard/notifications/page";
import SettingsPage from "@/app/dashboard/settings/page";
import DashboardError from "@/app/dashboard/error";
import HomePage from "@/app/page";
import ListingLayout from "@/app/listings/layout";
import ListingDetailPage from "@/app/listings/[id]/page";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import admin from "@/tests/fixtures/qa/QA/account-admin.json";
import home from "@/tests/fixtures/qa/D/shell-landlord-home.json";
import landlordNotes from "@/tests/fixtures/qa/D/notifications-landlord.json";
import tenantNotes from "@/tests/fixtures/qa/D/notifications-tenant.json";
import emptyNotes from "@/tests/fixtures/qa/D/notifications-empty.json";
import settings from "@/tests/fixtures/qa/D/settings-landlord.json";
import detail from "@/tests/fixtures/qa/F2/listing-detail.json";
import { ConvexError } from "convex/values";
import type { QaScreen } from "./types";

const listingId = detail.listingId;
// One promise for the screen's lifetime: React's `use()` needs a stable thenable.
const listingParams = Promise.resolve({ id: listingId });
// What a render bug looks like to the boundary; its text must not be shown.
const renderBug = new TypeError("Cannot read properties of undefined (reading 'title')");
// A `userError` from Convex: its text is person-facing and is shown.
const userFacing = new ConvexError("This listing was removed by its owner.");
const noop = () => {};

/** Area D - notifications and the dashboard shell. */
export const screens: QaScreen[] = [
  {
    id: "d-shell-landlord-home",
    title: "Dashboard shell with the property owner home",
    path: "/dashboard/landlord",
    fixtures: [landlord, home, landlordNotes],
    render: () => (
      <DashboardLayout>
        <LandlordHome />
      </DashboardLayout>
    ),
  },
  {
    id: "d-notifications-landlord",
    title: "Notifications page, property owner with unread updates",
    path: "/dashboard/notifications",
    fixtures: [landlord, landlordNotes],
    render: () => (
      <DashboardLayout>
        <NotificationsPage />
      </DashboardLayout>
    ),
  },
  {
    id: "d-notifications-admin-empty",
    title: "Notifications page, administrator with none (admin rail)",
    path: "/dashboard/notifications",
    fixtures: [admin, emptyNotes],
    render: () => (
      <DashboardLayout>
        <NotificationsPage />
      </DashboardLayout>
    ),
  },
  {
    id: "d-settings-landlord",
    title: "Settings, property owner",
    path: "/dashboard/settings",
    fixtures: [landlord, landlordNotes, settings],
    render: () => (
      <DashboardLayout>
        <SettingsPage />
      </DashboardLayout>
    ),
  },
  {
    id: "d-dashboard-error",
    title: "Dashboard error boundary inside the shell",
    path: "/dashboard/landlord/analytics",
    fixtures: [landlord, landlordNotes],
    render: () => (
      <DashboardLayout>
        <DashboardError error={renderBug} retry={noop} reset={noop} />
      </DashboardLayout>
    ),
  },
  {
    id: "d-dashboard-error-user",
    title: "Dashboard error boundary showing a Convex user error",
    path: "/dashboard/landlord/listings",
    fixtures: [landlord, landlordNotes],
    render: () => (
      <DashboardLayout>
        <DashboardError error={userFacing} retry={noop} reset={noop} />
      </DashboardLayout>
    ),
  },
  {
    id: "d-public-bell-tenant",
    title: "Public header bell, signed-in traveler on a listing",
    path: `/listings/${listingId}`,
    params: { id: listingId },
    fixtures: [tenant, detail, tenantNotes],
    render: () => (
      <ListingLayout>
        <ListingDetailPage params={listingParams} />
      </ListingLayout>
    ),
  },
  {
    id: "d-public-bell-home",
    title: "Public header bell over the home hero, signed-in traveler",
    path: "/",
    fixtures: [tenant, tenantNotes],
    render: () => <HomePage />,
  },
];
