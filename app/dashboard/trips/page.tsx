import type { Metadata } from "next";
import { TripsView } from "@/components/bookings/trips-view";

export const metadata: Metadata = { title: "Trips", robots: { index: false, follow: false } };

export default function TripsPage() {
  return <TripsView />;
}
