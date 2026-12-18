"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser } from "@/hooks/use-current-user";
import { overviewHref } from "@/components/dashboard/nav";
import { DashboardPageSkeleton } from "@/components/dashboard/states";

/** /dashboard: send each role to its overview; un-onboarded users go to onboarding. */
export default function DashboardIndex() {
  const { user } = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    if (!user) return;
    router.replace(user.onboarded || user.role === "admin" ? overviewHref(user.role) : "/onboarding");
  }, [user, router]);
  return <DashboardPageSkeleton />;
}
