import type { Metadata } from "next";
import { OverviewConsole } from "@/components/admin/consoles/overview-console";

export const metadata: Metadata = { title: "Overview" };

export default function AdminOverviewPage() {
  return <OverviewConsole />;
}
