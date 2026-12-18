import DashboardLayout from "@/app/dashboard/layout";
import AdminHome from "@/app/dashboard/admin/page";
import AdminUsers from "@/app/dashboard/admin/users/page";
import AdminListings from "@/app/dashboard/admin/listings/page";
import AdminReports from "@/app/dashboard/admin/reports/page";
import AdminAudit from "@/app/dashboard/admin/audit/page";
import AdminWaitlist from "@/app/dashboard/admin/waitlist/page";
import AdminBookings from "@/app/dashboard/admin/bookings/page";
import AdminReviews from "@/app/dashboard/admin/reviews/page";
import AdminSupport from "@/app/dashboard/admin/support/page";
import SupportCases from "@/app/dashboard/support/page";
import SupportCase from "@/app/dashboard/support/[id]/page";
import Reviews from "@/app/dashboard/reviews/page";
import HousingRequests from "@/app/dashboard/housing-requests/page";
import admin from "@/tests/fixtures/qa/QA/account-admin.json";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import home from "@/tests/fixtures/qa/E/admin-home.json";
import users from "@/tests/fixtures/qa/E/admin-users.json";
import listings from "@/tests/fixtures/qa/E/admin-listings.json";
import reports from "@/tests/fixtures/qa/E/admin-reports.json";
import audit from "@/tests/fixtures/qa/E/admin-audit.json";
import waitlist from "@/tests/fixtures/qa/E/admin-waitlist.json";
import bookings from "@/tests/fixtures/qa/E/admin-bookings.json";
import reviewQueue from "@/tests/fixtures/qa/E/admin-reviews.json";
import supportQueue from "@/tests/fixtures/qa/E/admin-support.json";
import supportCase from "@/tests/fixtures/qa/E/support-case-staff.json";
import supportMine from "@/tests/fixtures/qa/E/support-mine.json";
import reviewsMine from "@/tests/fixtures/qa/E/reviews-mine.json";
import housing from "@/tests/fixtures/qa/E/housing-requests.json";
import type { QaScreen } from "./types";

const caseParams = Promise.resolve({ id: supportCase.caseId });

const adminScreen = (
  id: string,
  title: string,
  path: string,
  fixture: QaScreen["fixtures"][number],
  Page: () => React.ReactNode,
): QaScreen => ({
  id,
  title,
  path,
  fixtures: [admin, fixture],
  render: () => (
    <DashboardLayout>
      <Page />
    </DashboardLayout>
  ),
});

/** Area E - admin, trust and safety, reviews and support. */
export const screens: QaScreen[] = [
  adminScreen(
    "e-admin-overview",
    "Admin overview",
    "/dashboard/admin",
    home,
    AdminHome,
  ),
  adminScreen(
    "e-admin-users",
    "Admin accounts",
    "/dashboard/admin/users",
    users,
    AdminUsers,
  ),
  adminScreen(
    "e-admin-listings",
    "Admin listings",
    "/dashboard/admin/listings",
    listings,
    AdminListings,
  ),
  adminScreen(
    "e-admin-reports",
    "Admin analytics",
    "/dashboard/admin/reports",
    reports,
    AdminReports,
  ),
  adminScreen(
    "e-admin-audit",
    "Audit log",
    "/dashboard/admin/audit",
    audit,
    AdminAudit,
  ),
  adminScreen(
    "e-admin-waitlist",
    "Waitlist",
    "/dashboard/admin/waitlist",
    waitlist,
    AdminWaitlist,
  ),
  adminScreen(
    "e-admin-bookings",
    "Stay requests",
    "/dashboard/admin/bookings",
    bookings,
    AdminBookings,
  ),
  adminScreen(
    "e-admin-reviews",
    "Review moderation",
    "/dashboard/admin/reviews",
    reviewQueue,
    AdminReviews,
  ),
  adminScreen(
    "e-admin-support",
    "Support queue",
    "/dashboard/admin/support",
    supportQueue,
    AdminSupport,
  ),
  {
    id: "e-support-case",
    title: "Support case (staff)",
    path: `/dashboard/support/${supportCase.caseId}`,
    params: { id: supportCase.caseId },
    fixtures: [admin, supportCase],
    render: () => (
      <DashboardLayout>
        <SupportCase params={caseParams} />
      </DashboardLayout>
    ),
  },
  {
    id: "e-support-mine",
    title: "Your support cases",
    path: "/dashboard/support",
    fixtures: [tenant, supportMine],
    render: () => (
      <DashboardLayout>
        <SupportCases />
      </DashboardLayout>
    ),
  },
  {
    id: "e-reviews",
    title: "Your reviews",
    path: "/dashboard/reviews",
    fixtures: [tenant, reviewsMine],
    render: () => (
      <DashboardLayout>
        <Reviews />
      </DashboardLayout>
    ),
  },
  {
    id: "e-housing-requests",
    title: "Housing requests",
    path: "/dashboard/housing-requests",
    fixtures: [tenant, housing],
    render: () => (
      <DashboardLayout>
        <HousingRequests />
      </DashboardLayout>
    ),
  },
];
