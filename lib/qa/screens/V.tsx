import DashboardLayout from "@/app/dashboard/layout";
import ComponentLibrary from "@/app/dashboard/design-system/page";
import admin from "@/tests/fixtures/qa/QA/account-admin.json";
import library from "@/tests/fixtures/qa/V/component-library.json";
import type { QaScreen } from "./types";

/** Area V - design system and global motion. */
export const screens: QaScreen[] = [
  {
    id: "v-component-library",
    title: "Component library inside the admin shell",
    path: "/dashboard/design-system",
    fixtures: [admin, library],
    render: () => (
      <DashboardLayout>
        <ComponentLibrary />
      </DashboardLayout>
    ),
  },
];
