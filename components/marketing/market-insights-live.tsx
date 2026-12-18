"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { MarketInsightsView } from "./market-insights";

/** Subscribes to the bounded analytics queries and renders MarketInsightsView. */
export function MarketInsightsLive() {
  const prices = useQuery(api.analytics.getPricesByCity);
  const stats = useQuery(api.analytics.getPlatformStats);
  const types = useQuery(api.analytics.getPropertyTypeDistribution);
  const amenities = useQuery(api.analytics.getTopAmenities);
  const data =
    prices === undefined || stats === undefined || types === undefined || amenities === undefined
      ? undefined
      : { prices, stats, types, amenities };
  return <MarketInsightsView data={data} />;
}
