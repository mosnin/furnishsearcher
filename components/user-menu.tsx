"use client";

import Link from "next/link";
import { useClerk } from "@clerk/nextjs";
import {
  ArrowLeftRight,
  CalendarRange,
  Heart,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Plane,
  Settings,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRoleSwitch } from "@/components/dashboard/role-switcher";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

export type AccountRole = "tenant" | "landlord" | "admin";

export interface AccountUser {
  name: string;
  email?: string;
  avatar?: string | null;
  role: AccountRole;
}

export interface AccountLink {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Account destinations for a role. Shared by the desktop menu and the mobile sheet. */
export function accountLinks(role: AccountRole): AccountLink[] {
  const links: AccountLink[] = [{ key: "dashboard", label: "Dashboard", href: "/dashboard", icon: LayoutDashboard }];
  if (role === "landlord") {
    links.push({ key: "reservations", label: "Reservations", href: "/dashboard/reservations", icon: CalendarRange });
  } else {
    links.push({ key: "trips", label: "Trips", href: "/dashboard/trips", icon: Plane });
  }
  links.push(
    { key: "messages", label: "Messages", href: "/dashboard/messages", icon: MessageSquare },
    { key: "saved", label: "Saved", href: "/dashboard/tenant/saved", icon: Heart },
    { key: "profile", label: "Profile", href: "/dashboard/profile", icon: User },
    { key: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings }
  );
  if (role === "admin") links.push({ key: "admin", label: "Admin", href: "/dashboard/admin", icon: ShieldCheck });
  return links;
}

export function switchLabel(role: AccountRole): string | null {
  if (role === "admin") return null;
  return role === "landlord" ? "Switch to traveling" : "Switch to hosting";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.map((p) => p[0]).join("").slice(0, 2) || "?").toUpperCase();
}

export function UserAvatar({ user, className }: { user: Pick<AccountUser, "name" | "avatar">; className?: string }) {
  return (
    <Avatar className={cn("h-8 w-8", className)}>
      {user.avatar ? <AvatarImage src={user.avatar} alt="" /> : null}
      <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{initials(user.name)}</AvatarFallback>
    </Avatar>
  );
}

const itemClass = "min-h-10 cursor-pointer gap-2.5 rounded-lg px-2.5 text-sm";

/** Presentational account dropdown. */
export function UserMenuView({
  user,
  onSwitchRole,
  switching = false,
  onSignOut,
  defaultOpen,
}: {
  user: AccountUser;
  onSwitchRole?: () => void;
  switching?: boolean;
  onSignOut: () => void;
  /** Gallery only: render opened. */
  defaultOpen?: boolean;
}) {
  const sw = switchLabel(user.role);
  return (
    <DropdownMenu defaultOpen={defaultOpen} modal={false}>
      <DropdownMenuTrigger
        className="press flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        aria-label={`Account menu for ${user.name}`}
      >
        <UserAvatar user={user} className="h-9 w-9 border border-border" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-xl p-1.5 shadow-lg">
        <DropdownMenuLabel className="flex items-center gap-3 px-2.5 py-2 font-normal">
          <UserAvatar user={user} className="h-10 w-10" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-foreground">{user.name}</span>
            {user.email ? <span className="block truncate text-xs text-muted-foreground">{user.email}</span> : null}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {accountLinks(user.role).map((l) => (
          <DropdownMenuItem key={l.key} asChild className={itemClass}>
            <Link href={l.href}>
              <l.icon className="h-4 w-4 text-muted-foreground" aria-hidden />
              {l.label}
            </Link>
          </DropdownMenuItem>
        ))}
        {sw && onSwitchRole ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className={itemClass}
              disabled={switching}
              onSelect={(e) => {
                e.preventDefault();
                onSwitchRole();
              }}
            >
              <ArrowLeftRight className="h-4 w-4 text-muted-foreground" aria-hidden />
              {switching ? "Switching..." : sw}
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem className={itemClass} onSelect={onSignOut}>
          <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Sign out through Clerk, back to the homepage. */
export function useSignOut() {
  const { signOut } = useClerk();
  return () => {
    signOut({ redirectUrl: "/" }).catch((e: unknown) => toast.error(errorMessage(e)));
  };
}

/** Connected account menu: role switch via users.setMyRole, sign out via Clerk. */
export function UserMenu({ user }: { user: AccountUser }) {
  const { switchTo, pending } = useRoleSwitch();
  const signOut = useSignOut();
  return (
    <UserMenuView
      user={user}
      switching={pending}
      onSwitchRole={() => switchTo(user.role === "landlord" ? "tenant" : "landlord")}
      onSignOut={signOut}
    />
  );
}

export default UserMenu;
