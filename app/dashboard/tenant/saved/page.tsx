import type { Metadata } from "next";
import { GuestSaved } from "@/components/dashboard/guest-views";

export const metadata: Metadata = { title: "Saved homes" };

export default function SavedPage() {
  return <GuestSaved />;
}
