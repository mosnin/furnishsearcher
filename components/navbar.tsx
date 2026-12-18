"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useConvexAuth, useQuery } from "convex/react";
import { ArrowLeftRight, LogOut, Menu, MessageSquare } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/home/logo";
import { CountBadge, NotificationBellView, formatCount } from "@/components/notification-bell";
import { NotificationList } from "@/components/notifications/notification-list";
import {
  UserAvatar,
  UserMenu,
  accountLinks,
  switchLabel,
  useSignOut,
  type AccountUser,
} from "@/components/user-menu";
import { useRoleSwitch } from "@/components/dashboard/role-switcher";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const NAV_LINKS = [
  { label: "Search", href: "/search" },
  { label: "How it works", href: "/how-it-works" },
  { label: "List your property", href: "/list-your-property" },
  { label: "Waitlist", href: "/waitlist" },
] as const;

const SIGN_IN_HREF = "/sign-in";
const SIGN_UP_HREF = "/sign-up";

export type NavAuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: AccountUser; unreadMessages: number; unreadNotifications: number };

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function MessagesLink({ count }: { count: number }) {
  return (
    <Link
      href="/dashboard/messages"
      aria-label={count > 0 ? `Messages, ${formatCount(count)} unread` : "Messages"}
      className="press relative flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <MessageSquare className="h-5 w-5" aria-hidden />
      <CountBadge count={count} />
    </Link>
  );
}

const mobileRow =
  "flex min-h-12 items-center gap-3 rounded-lg px-3 text-[15px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Presentational navbar. Sticky; turns translucent with a backdrop blur once
 * the page scrolls. All data comes in through props so the gallery can render it.
 */
export function NavbarView({
  pathname,
  auth,
  scrolled,
  bell,
  account,
  onSwitchRole,
  switching,
  onSignOut,
}: {
  pathname: string;
  auth: NavAuthState;
  scrolled: boolean;
  /** Desktop + mobile bell (signed in). */
  bell?: ReactNode;
  /** Desktop account menu (signed in). */
  account?: ReactNode;
  onSwitchRole?: () => void;
  switching?: boolean;
  onSignOut?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const signedIn = auth.status === "signed-in" ? auth : null;

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b transition-[background-color,border-color,box-shadow] duration-base ease-standard",
        scrolled
          ? "border-border bg-background/80 shadow-sm backdrop-blur-xl supports-[backdrop-filter]:bg-background/70"
          : "border-transparent bg-background"
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Logo />

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((l) => {
            const active = isActive(pathname, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-2 text-[15px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="link-underline pb-0.5">{l.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-1.5">
          {auth.status === "loading" ? (
            <div className="hidden items-center gap-2 md:flex" aria-hidden>
              <Skeleton className="h-9 w-20 rounded-xl" />
              <Skeleton className="h-9 w-9 rounded-full" />
            </div>
          ) : signedIn ? (
            <>
              <MessagesLink count={signedIn.unreadMessages} />
              {bell}
              <div className="hidden md:block">{account}</div>
            </>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Button asChild variant="ghost" className="press">
                <Link href={SIGN_IN_HREF}>Sign in</Link>
              </Button>
              <Button asChild className="press">
                <Link href={SIGN_UP_HREF}>Get started</Link>
              </Button>
            </div>
          )}

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open menu"
                className="press flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="flex w-[88vw] max-w-sm flex-col gap-0 overflow-y-auto p-0">
              <SheetHeader className="border-b border-border px-5 py-4 text-left">
                <SheetTitle className="text-base">{SITE.name}</SheetTitle>
                <SheetDescription className="sr-only">Site navigation</SheetDescription>
              </SheetHeader>

              {signedIn ? (
                <div className="flex items-center gap-3 border-b border-border px-5 py-4">
                  <UserAvatar user={signedIn.user} className="h-10 w-10" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{signedIn.user.name}</p>
                    {signedIn.user.email ? <p className="truncate text-xs text-muted-foreground">{signedIn.user.email}</p> : null}
                  </div>
                </div>
              ) : null}

              <nav aria-label="Mobile" className="flex flex-col gap-0.5 p-3">
                {NAV_LINKS.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={close}
                    aria-current={isActive(pathname, l.href) ? "page" : undefined}
                    className={cn(mobileRow, isActive(pathname, l.href) && "bg-muted")}
                  >
                    {l.label}
                  </Link>
                ))}
              </nav>

              {signedIn ? (
                <div className="flex flex-col gap-0.5 border-t border-border p-3">
                  <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Account</p>
                  {accountLinks(signedIn.user.role).map((l) => (
                    <Link key={l.key} href={l.href} onClick={close} className={mobileRow}>
                      <l.icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                      <span className="flex-1">{l.label}</span>
                      {l.key === "messages" && signedIn.unreadMessages > 0 ? (
                        <span className="rounded-full bg-destructive px-2 py-0.5 text-[11px] font-semibold text-destructive-foreground">
                          {formatCount(signedIn.unreadMessages)}
                        </span>
                      ) : null}
                    </Link>
                  ))}
                  {switchLabel(signedIn.user.role) && onSwitchRole ? (
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => {
                        close();
                        onSwitchRole();
                      }}
                      className={cn(mobileRow, "text-left disabled:opacity-50")}
                    >
                      <ArrowLeftRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                      {switchLabel(signedIn.user.role)}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onSignOut?.();
                    }}
                    className={cn(mobileRow, "text-left")}
                  >
                    <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden />
                    Sign out
                  </button>
                </div>
              ) : auth.status === "signed-out" ? (
                <div className="mt-auto flex flex-col gap-2 border-t border-border p-5">
                  <Button asChild size="lg" className="press h-12 w-full">
                    <Link href={SIGN_UP_HREF} onClick={close}>
                      Get started
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline" className="press h-12 w-full">
                    <Link href={SIGN_IN_HREF} onClick={close}>
                      Sign in
                    </Link>
                  </Button>
                </div>
              ) : null}
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function useScrolled(threshold = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return scrolled;
}

/** Connected navbar: Clerk/Convex auth, users.me, messages + notifications unread counts. */
export default function Navbar() {
  const pathname = usePathname() ?? "/";
  const scrolled = useScrolled();
  const { isAuthenticated } = useConvexAuth();
  const { user, isLoading } = useCurrentUser();
  const unreadMessages = useQuery(api.messages.unreadCount, isAuthenticated ? {} : "skip") ?? 0;
  const unreadNotifications = useQuery(api.notifications.unreadCount, isAuthenticated ? {} : "skip") ?? 0;
  const { switchTo, pending } = useRoleSwitch();
  const signOut = useSignOut();

  let auth: NavAuthState;
  let account: AccountUser | null = null;
  // Authenticated but the Convex row is not synced yet: keep the loading state.
  if (isLoading || (isAuthenticated && !user)) auth = { status: "loading" };
  else if (user) {
    account = {
      name: user.displayName || user.name || "Member",
      email: user.email,
      avatar: user.profilePhoto ?? user.avatar,
      role: user.role,
    };
    auth = { status: "signed-in", user: account, unreadMessages, unreadNotifications };
  } else auth = { status: "signed-out" };

  return (
    <NavbarView
      pathname={pathname}
      auth={auth}
      scrolled={scrolled}
      bell={account ? <NotificationBellView count={unreadNotifications} panel={<NotificationList compact />} /> : undefined}
      account={account ? <UserMenu user={account} /> : undefined}
      switching={pending}
      onSwitchRole={account ? () => switchTo(account.role === "landlord" ? "tenant" : "landlord") : undefined}
      onSignOut={signOut}
    />
  );
}
