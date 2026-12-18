import type { Metadata } from "next";
import { MySettings } from "@/components/dashboard/settings-view";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return <MySettings />;
}
