import DashboardLayout from "@/app/dashboard/layout";
import AdminHome from "@/app/dashboard/admin/page";
import admin from "@/tests/fixtures/qa/QA/account-admin.json";
import overview from "@/tests/fixtures/qa/E/admin-overview.json";
import type { QaScreen } from "./types";

/** Area E - admin, trust and safety. */
export const screens: QaScreen[] = [
  {
    id: "e-admin-overview",
    title: "Admin overview",
    path: "/dashboard/admin",
    fixtures: [admin, overview],
    render: () => (
      <DashboardLayout>
        <AdminHome />
      </DashboardLayout>
    ),
  },
];
