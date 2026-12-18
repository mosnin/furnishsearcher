import DashboardLayout from "@/app/dashboard/layout";
import TravelerHome from "@/app/dashboard/tenant/page";
import SavedListingsPage from "@/app/dashboard/tenant/saved/page";
import SavedSearchesPage from "@/app/dashboard/tenant/searches/page";
import ProfilePage from "@/app/dashboard/profile/page";
import ProfileLoading from "@/app/dashboard/profile/loading";
import RentalToolPage from "@/app/dashboard/rental-tools/[tool]/page";
import AccountLayout from "@/app/account/layout";
import AccountPage from "@/app/account/page";
import WishlistPage from "@/app/account/saved/page";
import { OnboardingFrame } from "@/app/onboarding/onboarding-frame";
import OnboardingPage from "@/app/onboarding/page";
import { RemoveSavedDialog } from "@/components/remove-saved-dialog";
import { LeadEmailPreferences } from "@/components/lead-email-preferences";
import { PageHeader, Panel } from "@/components/ui-system/primitives";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import home from "@/tests/fixtures/qa/I/tenant-home.json";
import saved from "@/tests/fixtures/qa/I/saved.json";
import searches from "@/tests/fixtures/qa/I/tenant-searches.json";
import profileTenant from "@/tests/fixtures/qa/I/profile-tenant.json";
import profileLandlord from "@/tests/fixtures/qa/I/profile-landlord.json";
import onboarding from "@/tests/fixtures/qa/I/onboarding.json";
import leadEmail from "@/tests/fixtures/qa/I/lead-email-preferences.json";
import type { QaFixture } from "../fixtures";
import type { QaScreen } from "./types";

/** Every saved card shows a filled heart, as on the real wishlist. */
const hearts: QaFixture = { results: { "saved:isSaved": true } };
const emptySaved: QaFixture = {
  results: { "saved:mine": [], "savedSearches:mine": [] },
};

/** Area I - account, onboarding and traveler dashboards. */
export const screens: QaScreen[] = [
  {
    id: "i-tenant-home",
    title: "Traveler home",
    path: "/dashboard/tenant",
    fixtures: [tenant, home],
    render: () => (
      <DashboardLayout>
        <TravelerHome />
      </DashboardLayout>
    ),
  },
  {
    id: "i-onboarding",
    title: "Onboarding: choose an account type",
    path: "/onboarding",
    fixtures: [onboarding],
    render: () => (
      <OnboardingFrame>
        <OnboardingPage />
      </OnboardingFrame>
    ),
  },
  {
    id: "i-account",
    title: "Account, traveler",
    path: "/account",
    fixtures: [tenant, profileTenant],
    render: () => (
      <AccountLayout>
        <AccountPage />
      </AccountLayout>
    ),
  },
  {
    id: "i-account-landlord",
    title: "Account, property owner",
    path: "/account",
    fixtures: [landlord, profileLandlord],
    render: () => (
      <AccountLayout>
        <AccountPage />
      </AccountLayout>
    ),
  },
  {
    id: "i-account-saved",
    title: "Wishlist with an unavailable property",
    path: "/account/saved",
    fixtures: [tenant, saved, hearts],
    render: () => (
      <AccountLayout>
        <WishlistPage />
      </AccountLayout>
    ),
  },
  {
    id: "i-account-saved-empty",
    title: "Wishlist, empty",
    path: "/account/saved",
    fixtures: [tenant, emptySaved],
    render: () => (
      <AccountLayout>
        <WishlistPage />
      </AccountLayout>
    ),
  },
  {
    id: "i-tenant-saved",
    title: "Saved rentals",
    path: "/dashboard/tenant/saved",
    fixtures: [tenant, saved],
    render: () => (
      <DashboardLayout>
        <SavedListingsPage />
      </DashboardLayout>
    ),
  },
  {
    id: "i-tenant-saved-remove",
    title: "Saved rentals, remove confirmation open",
    path: "/dashboard/tenant/saved",
    fixtures: [tenant, saved],
    render: () => (
      <DashboardLayout>
        <SavedListingsPage />
        <RemoveSavedDialog
          open
          onOpenChange={() => undefined}
          onConfirm={() => undefined}
          busy={false}
        />
      </DashboardLayout>
    ),
  },
  {
    id: "i-tenant-saved-empty",
    title: "Saved rentals, empty",
    path: "/dashboard/tenant/saved",
    fixtures: [tenant, emptySaved],
    render: () => (
      <DashboardLayout>
        <SavedListingsPage />
      </DashboardLayout>
    ),
  },
  {
    id: "i-tenant-searches",
    title: "Saved searches",
    path: "/dashboard/tenant/searches",
    fixtures: [tenant, searches],
    render: () => (
      <DashboardLayout>
        <SavedSearchesPage />
      </DashboardLayout>
    ),
  },
  {
    id: "i-profile-tenant",
    title: "Profile, traveler",
    path: "/dashboard/profile",
    fixtures: [tenant, profileTenant],
    render: () => (
      <DashboardLayout>
        <ProfilePage />
      </DashboardLayout>
    ),
  },
  {
    id: "i-profile-landlord",
    title: "Profile, property owner",
    path: "/dashboard/profile",
    fixtures: [landlord, profileLandlord],
    render: () => (
      <DashboardLayout>
        <ProfilePage />
      </DashboardLayout>
    ),
  },
  {
    id: "i-profile-loading",
    title: "Profile route loading skeleton",
    path: "/dashboard/profile",
    fixtures: [tenant],
    render: () => (
      <DashboardLayout>
        <ProfileLoading />
      </DashboardLayout>
    ),
  },
  {
    id: "i-rental-tools-screening-landlord",
    title: "Rental tools: screening, property owner",
    path: "/dashboard/rental-tools/screening",
    params: { tool: "screening" },
    fixtures: [landlord],
    render: () => (
      <DashboardLayout>
        <RentalToolPage />
      </DashboardLayout>
    ),
  },
  {
    id: "i-rental-tools-screening-tenant",
    title: "Rental tools: screening, traveler",
    path: "/dashboard/rental-tools/screening",
    params: { tool: "screening" },
    fixtures: [tenant],
    render: () => (
      <DashboardLayout>
        <RentalToolPage />
      </DashboardLayout>
    ),
  },
  {
    id: "i-rental-tools-lease-landlord",
    title: "Rental tools: leases, property owner",
    path: "/dashboard/rental-tools/lease",
    params: { tool: "lease" },
    fixtures: [landlord],
    render: () => (
      <DashboardLayout>
        <RentalToolPage />
      </DashboardLayout>
    ),
  },
  {
    // The component is mounted by area B's requests page; this screen shows it
    // on its own inside the dashboard shell.
    id: "i-lead-email-preferences",
    title: "Lead notification email setting",
    path: "/dashboard/landlord/requests",
    fixtures: [landlord, leadEmail],
    render: () => (
      <DashboardLayout>
        <div className="ds-page">
          <PageHeader title="Tenant requests" />
          <Panel>
            <div className="ds-widget-body" style={{ paddingTop: 18 }}>
              <LeadEmailPreferences />
            </div>
          </Panel>
        </div>
      </DashboardLayout>
    ),
  },
];
