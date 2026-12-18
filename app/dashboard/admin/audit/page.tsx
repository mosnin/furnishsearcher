import type { Metadata } from "next";
import { AuditConsole } from "@/components/admin/consoles/audit-console";

export const metadata: Metadata = { title: "Audit log" };

export default function AdminAuditPage() {
  return <AuditConsole />;
}
