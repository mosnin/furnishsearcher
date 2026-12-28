"use client";
import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { SignOut, ShieldCheck, UserCircle } from "@phosphor-icons/react";
import { useSignOutTo } from "@/components/auth/use-account";

/** The dashboard bar's account menu (replaces the previous provider's user button). */
export function DashboardAccountMenu({
  name,
  email,
}: {
  name?: string;
  email?: string;
}) {
  const signOutTo = useSignOutTo();
  const initial = (name || email || "A").trim().charAt(0).toUpperCase();
  return (
    <Menu.Root>
      <Menu.Trigger className="dashboard-avatar" aria-label="Open account menu">
        {initial}
      </Menu.Trigger>
      <Menu.Portal>
        <div className="furnish-ui ds-portal">
          <Menu.Positioner side="bottom" align="end" sideOffset={8}>
            <Menu.Popup className="ds-menu dashboard-account-menu">
              <div className="dashboard-account-menu-id">
                <strong>{name || "Your account"}</strong>
                {email ? <small>{email}</small> : null}
              </div>
              <Menu.Separator className="dashboard-account-menu-rule" />
              <Menu.LinkItem
                className="ds-menu-item"
                render={<Link href="/account" />}
              >
                <UserCircle size={15} /> Account
              </Menu.LinkItem>
              <Menu.LinkItem
                className="ds-menu-item"
                render={<Link href="/account/security" />}
              >
                <ShieldCheck size={15} /> Sign-in and security
              </Menu.LinkItem>
              <Menu.Separator className="dashboard-account-menu-rule" />
              <Menu.Item
                className="ds-menu-item"
                onClick={() => void signOutTo("/")}
              >
                <SignOut size={15} /> Sign out
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </div>
      </Menu.Portal>
    </Menu.Root>
  );
}
