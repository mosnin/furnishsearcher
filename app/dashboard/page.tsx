"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { dashboardHome } from "@/lib/dashboard-access";

/** `/dashboard` sends each account to its role's home page. */
export default function DashboardPage() {
  const router = useRouter();
  const { authUserId: userId, isLoaded } = useAuthState();
  const convexUser = useCurrentAccount();

  useEffect(() => {
    if (!isLoaded) return;
    if (!userId) {
      router.replace("/sign-in");
      return;
    }
    if (convexUser === undefined) return; // still loading
    // No app account yet: the traveler home is the safe default.
    router.replace(dashboardHome(convexUser?.role ?? "tenant"));
  }, [isLoaded, userId, convexUser, router]);

  return (
    <div className="ds-empty" role="status">
      Opening your dashboard…
    </div>
  );
}
