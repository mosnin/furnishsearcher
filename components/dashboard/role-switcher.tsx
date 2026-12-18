"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { ArrowLeftRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { DashRole } from "./nav";

/** Presentational switch button. Admins cannot change role here (the server refuses). */
export function RoleSwitchButton({
  role,
  pending,
  onSwitch,
  className,
}: {
  role: DashRole;
  pending?: boolean;
  onSwitch: () => void;
  className?: string;
}) {
  if (role === "admin") return null;
  const label = role === "landlord" ? "Switch to traveling" : "Switch to hosting";
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onSwitch}
      disabled={pending}
      className={cn("press h-11 w-full justify-start gap-2", className)}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowLeftRight className="h-4 w-4" aria-hidden />}
      {label}
    </Button>
  );
}

/** Switches between guest (tenant) and host (landlord) and lands on the new overview. */
export function useRoleSwitch() {
  const setMyRole = useMutation(api.users.setMyRole);
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const switchTo = async (role: "tenant" | "landlord") => {
    setPending(true);
    try {
      await setMyRole({ role });
      toast.success(role === "landlord" ? "You're in hosting mode" : "You're in traveling mode");
      router.push(role === "landlord" ? "/dashboard/landlord" : "/dashboard/tenant");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPending(false);
    }
  };
  return { switchTo, pending };
}

export function RoleSwitcher({ role, className }: { role: DashRole; className?: string }) {
  const { switchTo, pending } = useRoleSwitch();
  return (
    <RoleSwitchButton
      role={role}
      pending={pending}
      className={className}
      onSwitch={() => switchTo(role === "landlord" ? "tenant" : "landlord")}
    />
  );
}
