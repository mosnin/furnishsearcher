import DashboardLayout from "@/app/dashboard/layout";
import TravelerHome from "@/app/dashboard/tenant/page";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import home from "@/tests/fixtures/qa/I/tenant-home.json";
import type { QaScreen } from "./types";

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
];
