import type { Metadata } from "next";
import { WaitlistConsole } from "@/components/admin/consoles/waitlist-console";

export const metadata: Metadata = { title: "Waitlist" };

export default function AdminWaitlistPage() {
  return <WaitlistConsole />;
}
