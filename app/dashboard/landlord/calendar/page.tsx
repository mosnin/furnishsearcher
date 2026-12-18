import type { Metadata } from "next";
import { CalendarPicker } from "@/components/dashboard/availability-view";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage() {
  return <CalendarPicker />;
}
