"use client";

import type { ReactNode } from "react";
import { Building2 } from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { EmptyState, PageContainer } from "./ui";
import { useRoleSwitch } from "./role-switcher";
import { DashboardPageSkeleton } from "./states";

/** Gate for /dashboard/landlord/*: travelers see a switch-to-hosting prompt instead of host tools. */
export function HostOnly({ children }: { children: ReactNode }) {
  const { user } = useCurrentUser();
  const { switchTo, pending } = useRoleSwitch();
  if (user === undefined) return <DashboardPageSkeleton />;
  if (user === null) return null; // the shell shows the finishing-setup state
  if (user.role === "landlord" || user.role === "admin") return <>{children}</>;
  return (
    <PageContainer>
      <EmptyState
        icon={Building2}
        title="Hosting tools are for hosts"
        description="Switch your account to hosting to list a place, manage your calendar and reply to reservation requests. You can switch back any time."
        action={
          <Button className="press" disabled={pending} onClick={() => switchTo("landlord")}>
            Switch to hosting
          </Button>
        }
      />
    </PageContainer>
  );
}
