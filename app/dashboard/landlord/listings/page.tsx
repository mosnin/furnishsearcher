import type { Metadata } from "next";
import { HostListings } from "@/components/dashboard/host-listings";

export const metadata: Metadata = { title: "Listings" };

export default function HostListingsPage() {
  return <HostListings />;
}
