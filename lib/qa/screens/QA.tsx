import AccountLayout from "@/app/account/layout";
import SecurityPage from "@/app/account/security/page";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import type { QaScreen } from "./types";

/**
 * Harness-owned screens. `/account/security` talks to Better Auth over HTTP, not
 * Convex: without a backend its session and account lists come back empty, so
 * this screen shows the page shell with the signed-in fixture user.
 */
export const screens: QaScreen[] = [
  {
    id: "qa-account-security",
    title: "Sign-in and security",
    path: "/account/security",
    fixtures: [tenant],
    render: () => (
      <AccountLayout>
        <SecurityPage />
      </AccountLayout>
    ),
  },
];
