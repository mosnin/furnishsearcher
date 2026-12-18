import type { Metadata } from "next";
import { HostRequests } from "@/components/dashboard/requests-view";

export const metadata: Metadata = { title: "Housing requests" };

export default function RequestsPage() {
  return <HostRequests />;
}
