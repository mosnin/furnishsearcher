import type { Metadata } from "next";
import { ReservationsView } from "@/components/bookings/reservations-view";

export const metadata: Metadata = { title: "Reservations", robots: { index: false, follow: false } };

export default function ReservationsPage() {
  return <ReservationsView />;
}
