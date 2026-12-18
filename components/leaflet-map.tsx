"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { LeafletMapProps } from "./leaflet-map-inner";

/** Leaflet only loads in the browser, and only when a map is actually rendered. */
const LeafletMapInner = dynamic(() => import("./leaflet-map-inner"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" aria-label="Loading map" />,
});

export type { LeafletMapProps };

export default function LeafletMap(props: LeafletMapProps) {
  return <LeafletMapInner {...props} />;
}
