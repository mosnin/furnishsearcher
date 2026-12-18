import DashboardLayout from "@/app/dashboard/layout";
import InquiriesPage from "@/app/dashboard/inquiries/page";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import inquiries from "@/tests/fixtures/qa/B/inquiries.json";
import type { QaScreen } from "./types";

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
];
