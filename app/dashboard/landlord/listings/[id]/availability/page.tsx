import type { Metadata } from "next";
import { ListingAvailability } from "@/components/dashboard/availability-view";

export const metadata: Metadata = { title: "Calendar" };

export default async function AvailabilityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListingAvailability id={id} />;
}
