import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingsConsole } from "@/components/admin/consoles/bookings-console";
import { AdminSkeleton } from "@/components/admin/admin-gate";

export const metadata: Metadata = { title: "Bookings" };

export default function AdminBookingsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <BookingsConsole />
    </Suspense>
  );
}
