import DashboardLayout from "@/app/dashboard/layout";
import MessagesPage from "@/app/dashboard/messages/page";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import inbox from "@/tests/fixtures/qa/C/inbox.json";
import type { QaScreen } from "./types";

/** Area C - messaging and realtime. */
export const screens: QaScreen[] = [
  {
    id: "c-inbox-landlord",
    title: "Messages inbox, property owner",
    path: "/dashboard/messages",
    fixtures: [landlord, inbox],
    render: () => (
      <DashboardLayout>
        <MessagesPage />
      </DashboardLayout>
    ),
  },
];
