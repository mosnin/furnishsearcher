import DashboardLayout from "@/app/dashboard/layout";
import LandlordListingsPage from "@/app/dashboard/landlord/listings/page";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import listings from "@/tests/fixtures/qa/G/landlord-listings.json";
import type { QaScreen } from "./types";

/** Area G - host listing management. */
export const screens: QaScreen[] = [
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
];
