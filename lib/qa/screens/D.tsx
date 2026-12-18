import DashboardLayout from "@/app/dashboard/layout";
import LandlordHome from "@/app/dashboard/landlord/page";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import home from "@/tests/fixtures/qa/D/shell-landlord-home.json";
import type { QaScreen } from "./types";

/** Area D - notifications and the dashboard shell. */
export const screens: QaScreen[] = [
  {
    id: "d-shell-landlord-home",
    title: "Dashboard shell with the property owner home",
    path: "/dashboard/landlord",
    fixtures: [landlord, home],
    render: () => (
      <DashboardLayout>
        <LandlordHome />
      </DashboardLayout>
    ),
  },
];
