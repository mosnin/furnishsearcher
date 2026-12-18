import type { Metadata } from "next";
import { HostOverview } from "@/components/dashboard/host-overview";

export const metadata: Metadata = { title: "Hosting" };

export default function HostOverviewPage() {
  return <HostOverview />;
}
