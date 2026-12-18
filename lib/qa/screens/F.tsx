import { MarketInsightsContent } from "@/app/market-insights/market-insights-content";
import { HousingRequestContent } from "@/app/housing-request/housing-request-content";
import { ReferralContent } from "@/app/referral/referral-content";
import { CheckoutStatus } from "@/app/billing/success/checkout-status";
import { PublicFrame } from "@/components/public-page";
import signedOut from "@/tests/fixtures/qa/QA/signed-out.json";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import insights from "@/tests/fixtures/qa/F/market-insights.json";
import insightsData from "@/tests/fixtures/qa/F/market-insights-data.json";
import referralStats from "@/tests/fixtures/qa/F/referral-stats.json";
import checkoutCompleted from "@/tests/fixtures/qa/F/checkout-completed.json";
import housingPreview from "@/tests/fixtures/qa/F/housing-preview.json";
import accountIncomplete from "@/tests/fixtures/qa/F/account-incomplete.json";
import type { QaScreen } from "./types";

/**
 * Area F - public content, legal and waitlist. Screens render the page bodies, not the
 * route files: a route that exports `metadata` cannot load inside this client harness.
 */
export const screens: QaScreen[] = [
  {
    id: "f-market-insights",
    title: "Market insights, signed out",
    path: "/market-insights",
    fixtures: [signedOut, insights],
    render: () => <MarketInsightsContent />,
  },
  {
    id: "f-market-insights-data",
    title: "Market insights with recorded activity",
    path: "/market-insights",
    fixtures: [signedOut, insightsData],
    render: () => <MarketInsightsContent />,
  },
  {
    id: "f-housing-request",
    title: "Housing request form, signed in",
    path: "/housing-request",
    fixtures: [tenant, housingPreview],
    render: () => <HousingRequestContent />,
  },
  {
    id: "f-referral",
    title: "Referral link and stats, signed in",
    path: "/referral",
    fixtures: [tenant, referralStats],
    render: () => <ReferralContent />,
  },
  {
    id: "f-referral-incomplete",
    title: "Referral, signed in before account setup",
    path: "/referral",
    fixtures: [tenant, accountIncomplete],
    render: () => <ReferralContent />,
  },
  {
    id: "f-billing-success",
    title: "Checkout confirmed",
    path: "/billing/success",
    fixtures: [landlord, checkoutCompleted],
    render: () => (
      <PublicFrame>
        <CheckoutStatus checkoutId="chk_qa_completed" />
      </PublicFrame>
    ),
  },
];
