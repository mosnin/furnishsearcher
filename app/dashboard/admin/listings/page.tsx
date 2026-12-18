import type { Metadata } from "next";
import { Suspense } from "react";
import { ModerationConsole } from "@/components/admin/consoles/moderation-console";
import { AdminSkeleton } from "@/components/admin/admin-gate";

export const metadata: Metadata = { title: "Moderation" };

export default function AdminListingsPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <ModerationConsole />
    </Suspense>
  );
}
