import type { Metadata } from "next";
import { InboundConsole } from "@/components/admin/consoles/inbound-console";

export const metadata: Metadata = { title: "Inbound" };

export default function AdminInboundPage() {
  return <InboundConsole />;
}
