"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { LogIn } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { activeKey, mobilePrimary, navSections, type DashRole } from "./nav";
import { BrandLink, SidebarPanel, type BadgeCounts } from "./sidebar";
import { MobileNav } from "./mobile-nav";
import { RoleSwitcher } from "./role-switcher";
import { FinishingSetup, OnboardingBanner, SidebarSkeleton, DashboardPageSkeleton } from "./states";
import { cardClass } from "./ui";
import { cn } from "@/lib/utils";

function displayName(user: { displayName?: string; firstName?: string; name: string }) {
  return user.displayName || user.firstName || user.name || "Account";
}

/** Data-free shell frame so the gallery can render it. */
export function ShellFrame({
  role,
  pathname,
  badges,
  calendarHref,
  userLabel,
  roleLabel,
  footerExtra,
  banner,
  children,
  accountSlot,
}: {
  role: DashRole | null;
  pathname: string;
  badges?: BadgeCounts;
  calendarHref?: string;
  userLabel?: string;
  roleLabel?: string;
  footerExtra?: ReactNode;
  banner?: ReactNode;
  children: ReactNode;
  accountSlot?: ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMoreOpen(false);
  }

  const sections = role ? navSections(role, { calendarHref }) : [];
  const primary = role ? mobilePrimary(role, { calendarHref }) : [];
  const primaryActive = role ? activeKey(primary, pathname) : null;

  const footer = role ? (
    <div className="space-y-2">
      {footerExtra}
      <div className="flex items-center gap-3 rounded-xl bg-muted/60 px-3 py-2">
        {accountSlot}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{userLabel}</p>
          {roleLabel && <p className="text-xs text-muted-foreground">{roleLabel}</p>}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-muted/40">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-background md:flex md:flex-col">
        {role ? (
          <SidebarPanel sections={sections} pathname={pathname} badges={badges} footer={footer} />
        ) : (
          <>
            <div className="flex h-16 items-center border-b border-border px-4">
              <BrandLink />
            </div>
            <SidebarSkeleton />
          </>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur md:hidden">
          <BrandLink />
          {accountSlot}
        </header>
        <main id="main" className="min-h-0 flex-1 overflow-y-auto pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
          {banner}
          {children}
        </main>
        {role && (
          <MobileNav
            items={primary}
            pathname={pathname}
            badges={badges}
            onMore={() => setMoreOpen(true)}
            moreActive={primaryActive === null}
          />
        )}
      </div>

      {role && (
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetContent
            side="left"
            className="w-[86vw] max-w-xs p-0 data-[state=closed]:duration-base data-[state=open]:duration-base"
          >
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <div className="flex h-14 items-center border-b border-border px-4">
              <BrandLink />
            </div>
            <div className="h-[calc(100%-3.5rem)]">
              <SidebarPanel
                sections={sections}
                pathname={pathname}
                badges={badges}
                footer={footer}
                showBrand={false}
                onNavigate={() => setMoreOpen(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

function SignedOut() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className={cn(cardClass, "w-full max-w-md p-8 text-center")}>
        <h1 className="text-lg font-semibold text-foreground">Sign in to continue</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your dashboard is available once you&apos;re signed in.</p>
        <Button asChild className="press mt-5 gap-2">
          <Link href="/sign-in?redirect_url=/dashboard">
            <LogIn className="h-4 w-4" aria-hidden /> Sign in
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/dashboard";
  const { user, isLoading, isAuthenticated } = useCurrentUser();
  const role: DashRole | null = user ? user.role : null;
  const isHost = role === "landlord" || role === "admin";

  const unreadMessages = useQuery(api.messages.unreadCount, user ? {} : "skip");
  const unreadNotifications = useQuery(api.notifications.unreadCount, user ? {} : "skip");
  const pendingReservations = useQuery(api.bookings.hostPendingCount, user && isHost ? {} : "skip");
  const myListings = useQuery(api.listings.myListings, user && isHost ? {} : "skip");

  const calendarHref =
    myListings && myListings.length === 1
      ? `/dashboard/landlord/listings/${myListings[0]._id}/availability`
      : "/dashboard/landlord/calendar";

  const badges: BadgeCounts = {
    messages: unreadMessages ?? 0,
    notifications: unreadNotifications ?? 0,
    reservations: pendingReservations ?? 0,
  };

  let content: ReactNode = children;
  if (isLoading || (isAuthenticated && user === undefined)) content = <DashboardPageSkeleton />;
  else if (!isAuthenticated) content = <SignedOut />;
  else if (user === null) content = <FinishingSetup />;

  return (
    <ShellFrame
      role={role}
      pathname={pathname}
      badges={badges}
      calendarHref={calendarHref}
      userLabel={user ? displayName(user) : undefined}
      roleLabel={role === "admin" ? "Admin" : role === "landlord" ? "Hosting" : "Traveling"}
      footerExtra={role ? <RoleSwitcher role={role} /> : null}
      banner={user && !user.onboarded ? <OnboardingBanner /> : null}
      accountSlot={<UserButton appearance={{ elements: { avatarBox: "h-8 w-8" } }} />}
    >
      {content}
    </ShellFrame>
  );
}
