import MarketInsightsPage from "@/app/market-insights/page";
import signedOut from "@/tests/fixtures/qa/QA/signed-out.json";
import insights from "@/tests/fixtures/qa/F/market-insights.json";
import type { QaScreen } from "./types";

/** Area F - public content, legal and waitlist. */
export const screens: QaScreen[] = [
  {
    id: "f-market-insights",
    title: "Market insights, signed out",
    path: "/market-insights",
    fixtures: [signedOut, insights],
    render: () => <MarketInsightsPage />,
  },
];
