import { PublicFrame, PublicHeader } from "@/components/public-page";
import { MarketInsightsView } from "./market-insights-view";

/** The page body, shared by the route and its QA screen (lib/qa/screens/F.tsx). */
export function MarketInsightsContent() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="Market insights"
          description="Listed inventory and recorded search activity on Getaway. These figures describe this marketplace only and do not guarantee a stay."
        />
        <MarketInsightsView />
      </main>
    </PublicFrame>
  );
}
