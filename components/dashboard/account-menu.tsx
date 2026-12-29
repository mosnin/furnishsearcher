"use client";
import Link from "next/link";
import { Menu } from "@base-ui/react/menu";
import { SignOut, ShieldCheck, UserCircle } from "@/components/icons";
import { ProfileAvatar } from "@/components/profile-avatar";
import { WorkspaceSwitch } from "@/components/auth/workspace-switch";
import { useCurrentAccount, useSignOutTo } from "@/components/auth/use-account";

/** The dashboard bar's account menu (replaces the previous provider's user button). */
export function DashboardAccountMenu({
  name,
  email,
}: {
  name?: string;
  email?: string;
}) {
  const signOutTo = useSignOutTo();
  const account = useCurrentAccount();
  return (
    <Menu.Root>
      <Menu.Trigger className="dashboard-avatar" aria-label="Open account menu">
        <ProfileAvatar name={name || "Your account"} src={account?.profilePhoto} />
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
              <WorkspaceSwitch menu="dashboard" />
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
