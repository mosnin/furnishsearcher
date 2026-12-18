import type { Metadata } from "next";
import { ReportsConsole } from "@/components/admin/consoles/reports-console";

export const metadata: Metadata = { title: "Reports" };

export default function AdminReportsPage() {
  return <ReportsConsole />;
}
