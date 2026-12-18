import type { Metadata } from "next";
import { HostAnalytics } from "@/components/dashboard/analytics-view";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return <HostAnalytics />;
}
