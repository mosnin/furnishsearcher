import type { Metadata } from "next";
import { GuestOverview } from "@/components/dashboard/guest-views";

export const metadata: Metadata = { title: "Traveling" };

export default function GuestOverviewPage() {
  return <GuestOverview />;
}
