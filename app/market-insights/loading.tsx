import { PublicFrame, PublicHeader } from "@/components/public-page";

export default function MarketInsightsLoading() {
  return (
    <PublicFrame>
      <main className="public-content-width" aria-busy="true">
        <PublicHeader
          title="Market insights"
          description="Listed inventory and recorded search activity on Getaway. These figures describe this marketplace only and do not guarantee a stay."
        />
        <div className="w-market-stats" role="status" aria-label="Loading market data">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="ds-panel w-market-stat w-market-stat--loading t-skeleton" />
          ))}
        </div>
      </main>
    </PublicFrame>
  );
}
