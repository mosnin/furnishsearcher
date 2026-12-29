"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Menu } from "@base-ui/react/menu";
import { ArrowsLeftRight } from "@/components/icons";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { dashboardHome, canChooseMode } from "@/lib/dashboard-access";
import { errorMessage } from "@/lib/errors";
import { useCurrentAccount } from "./use-account";

export function WorkspaceSwitch({ menu, destination }: {
  menu?: "public" | "dashboard";
  destination?: string;
}) {
  const user = useCurrentAccount();
  const choose = useMutation(api.users.setWorkspace);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  if (!user || !canChooseMode(user) || user.accountTypePending) return null;
  const mode = user.role === "tenant" ? "landlord" : "tenant";
  const label = mode === "landlord" ? "Switch to hosting" : "Switch to traveling";

  async function switchMode() {
    if (pending) return;
    setPending(true);
    try {
      await choose({ mode, enableBoth: !user?.activeMode });
      router.push(destination || dashboardHome(mode));
    } catch (error) {
      toast.error(errorMessage(error, "Couldn’t switch accounts. Please try again."));
    } finally {
      setPending(false);
    }
  }

  const content = <><ArrowsLeftRight size={17} aria-hidden />{pending ? "Switching…" : label}</>;
  if (menu) {
    return <Menu.Item disabled={pending} onClick={switchMode}
      className={menu === "dashboard" ? "ds-menu-item" : "getaway-menu-switch"}>{content}</Menu.Item>;
  }
  return <button type="button" disabled={pending} onClick={switchMode}
    className="getaway-mode-switch">{content}</button>;
}
