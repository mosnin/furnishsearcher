import type { Metadata } from "next";
import { GuestSearches } from "@/components/dashboard/guest-views";

export const metadata: Metadata = { title: "Saved searches" };

export default function SearchesPage() {
  return <GuestSearches />;
}
