import type { Metadata } from "next";
import { MarketInsightsContent } from "./market-insights-content";

export const metadata: Metadata = {
  title: "Market insights",
  description: "Listed inventory and recorded search activity on globe, by city or across US markets.",
};

export default function MarketInsightsPage() {
  return <MarketInsightsContent />;
}
