"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/brand";
import Image from "next/image";
import { useQuery } from "convex/react";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { DashboardAccountMenu } from "@/components/dashboard/account-menu";
import { api } from "@/convex/_generated/api";
import { Collapsible } from "@base-ui/react/collapsible";
import { dashboardHome, dashboardRouteAllowed } from "@/lib/dashboard-access";
import {
  MagnifyingGlass,
  SidebarSimple,
  CaretDown,
  ArrowSquareOut,
  PlusCircle,
  List,
  Wrench,
} from "@phosphor-icons/react";
import { Button, Modal, Input } from "@/components/ui-system/primitives";
import { NumberPop } from "@/components/public-experience/motion";
import { NotificationBell } from "@/components/notification-bell";
import { badgeLabel } from "@/components/dashboard/notification-format";
import {
  dashboardGroups,
  rentalToolLinks,
  dashboardFooter,
  dashboardItemActive,
  componentLibraryAllowed,
  COMPONENT_LIBRARY_HREF,
  NOTIFICATIONS_HREF,
  type DashboardRole,
} from "@/components/dashboard/navigation";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isSignedIn, isLoaded, user: authUser } = useAuthState();
  const router = useRouter();
  const pathname = usePathname();
  const user = useCurrentAccount();
  const summary = useQuery(api.inbox.summary, user?._id ? {} : "skip");
  const unreadNotifications = useQuery(
    api.notifications.unreadCount,
    user?._id ? {} : "skip",
  );
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState("");
  const searchTrigger = useRef<HTMLElement | null>(null);
  const drawerTrigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (isLoaded && !isSignedIn)
      router.replace(`/sign-in?redirect=${encodeURIComponent(pathname)}`);
  }, [isLoaded, isSignedIn, router, pathname]);
  useEffect(() => {
    try {
      setCollapsed(
        localStorage.getItem("furnishsearcher.dashboard.rail") === "collapsed",
      );
    } catch {}
  }, []);
  useEffect(() => {
    setDrawer(false);
    setSearch(false);
  }, [pathname]);
  useEffect(() => {
    const open = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearch((v) => !v);
      }
    };
    window.addEventListener("keydown", open);
    return () => window.removeEventListener("keydown", open);
  }, []);
  useEffect(() => {
    if (user?.accountTypePending) {
      router.replace("/onboarding");
      return;
    }
    if (user && !routeAllowed(user.role, pathname))
      router.replace(dashboardHome(user.role));
  }, [user, pathname, router]);
  if (!isLoaded || !isSignedIn || user === undefined)
    return (
      <div className="furnish-ui ds-empty" role="status">
        Opening your workspace…
      </div>
    );
  if (user?.accountTypePending)
    return (
      <div className="furnish-ui ds-empty" role="status">
        Opening account setup…
      </div>
    );
  if (!user)
    return (
      <div className="furnish-ui ds-empty">
        <h1>Complete your account setup</h1>
        <Link href="/onboarding">Continue setup</Link>
      </div>
    );
  if (!routeAllowed(user.role, pathname))
    return (
      <div className="furnish-ui ds-empty" role="status">
        Opening your account dashboard…
      </div>
    );
  const role: DashboardRole = user.role;
  const groups = dashboardGroups(role);
  const footer = dashboardFooter(role);
  const pages = [
    ...groups
      .flatMap((group) => group.items)
      .filter((item) => item.href !== "/dashboard/rental-tools"),
    ...(role !== "admin" ? rentalToolLinks(role) : []),
    ...footer,
  ];
  // Real counts only: the badge shows nothing until the query answers.
  const navCount = (href: string) =>
    href === "/dashboard/messages"
      ? summary?.ready && summary.unread > 0
        ? {
            text: String(summary.unread),
            label: `${summary.unread} unread ${summary.unread === 1 ? "conversation" : "conversations"}`,
          }
        : null
      : href === NOTIFICATIONS_HREF && unreadNotifications
        ? {
            text: badgeLabel(unreadNotifications),
            label: `${unreadNotifications > 99 ? "More than 99" : unreadNotifications} unread ${unreadNotifications === 1 ? "notification" : "notifications"}`,
          }
        : null;
  const roleLabel =
    role === "landlord"
      ? "Property owner"
      : role === "admin"
        ? "Administration"
        : "Traveler";
  const rail = (mobile = false) => (
    <>
      <div className="dashboard-workspace" aria-label={`${roleLabel} account`}>
        <span className="dashboard-workspace-mark">
          <AccountIcon role={role} />
        </span>
        <span className="dashboard-workspace-text">
          <strong>{roleLabel}</strong>
          <small>{user?.name ?? "Your account"}</small>
        </span>
      </div>
      <nav
        aria-label={
          mobile ? "Mobile dashboard navigation" : "Dashboard navigation"
        }
      >
        {groups.map((group) => (
          <div className="dashboard-nav-group" key={group.label}>
            <p>{group.label}</p>
            {group.items.map((item) =>
              item.href === "/dashboard/rental-tools" ? (
                <RentalToolsNav
                  key={item.href}
                  role={role}
                  pathname={pathname}
                  collapsed={!mobile && collapsed}
                  onNavigate={() => setDrawer(false)}
                />
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className="dashboard-nav-link"
                  aria-current={
                    dashboardItemActive(pathname, item.href)
                      ? "page"
                      : undefined
                  }
                  title={item.label}
                  onClick={() => setDrawer(false)}
                >
                  <item.icon weight="fill" />
                  <span>{item.label}</span>
                  <NavCount count={navCount(item.href)} />
                </Link>
              ),
            )}
          </div>
        ))}
      </nav>
      <div className="dashboard-rail-footer">
        {role === "landlord" && (
          <Link
            href="/dashboard/landlord/listings/new"
            className="dashboard-nav-link"
            title="Add listing"
          >
            <PlusCircle weight="fill" />
            <span>Add listing</span>
          </Link>
        )}
        {footer.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="dashboard-nav-link"
            aria-current={
              dashboardItemActive(pathname, item.href) ? "page" : undefined
            }
            title={item.label}
          >
            <item.icon weight="fill" />
            <span>{item.label}</span>
          </Link>
        ))}
        {!mobile && (
          <button
            className="dashboard-collapse"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              setCollapsed(!collapsed);
              try {
                localStorage.setItem(
                  "furnishsearcher.dashboard.rail",
                  !collapsed ? "collapsed" : "expanded",
                );
              } catch {}
            }}
          >
            <SidebarSimple size={16} weight="fill" />
            <span>Collapse sidebar</span>
          </button>
        )}
      </div>
    </>
  );
  return (
    <div className="furnish-ui dashboard-shell" data-collapsed={collapsed}>
      <a href="#dashboard-main" className="dashboard-skip">
        Skip to content
      </a>
      <header className="dashboard-bar">
        <Button
          variant="ghost"
          size="icon"
          className="dashboard-mobile-trigger"
          ref={drawerTrigger}
          onClick={() => setDrawer(true)}
          aria-label="Open navigation"
        >
          <List size={20} />
        </Button>
        <Link href="/dashboard" className="dashboard-brand">
          <Brand size={32} />
        </Link>
        <button
          ref={searchTrigger as React.RefObject<HTMLButtonElement>}
          className="dashboard-bar-search"
          onClick={() => {
            setTerm("");
            setSearch(true);
          }}
        >
          <MagnifyingGlass size={16} />
          <span>Go to a page</span>
          <kbd>⌘ K</kbd>
        </button>
        <div className="dashboard-bar-right">
          <Link href="/search">
            Browse rentals <ArrowSquareOut size={13} />
          </Link>
          <NotificationBell variant="dashboard" />
          <DashboardAccountMenu
            name={user.name}
            email={authUser?.email ?? user.email}
          />
        </div>
      </header>
      <aside className="dashboard-rail">{rail()}</aside>
      <main id="dashboard-main" className="dashboard-main" tabIndex={-1}>
        {children}
      </main>
      <Modal
        open={drawer}
        onOpenChange={setDrawer}
        title="Navigation"
        className="ds-mobile-drawer"
        finalFocus={drawerTrigger}
      >
        <aside className="dashboard-rail">{rail(true)}</aside>
      </Modal>
      <Modal
        open={search}
        onOpenChange={setSearch}
        title="Go to a page"
        description="Find a page in your rental workspace."
        finalFocus={searchTrigger}
      >
        <div className="ds-nav-search">
          <Input
            aria-label="Find a dashboard page"
            placeholder="Search pages…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
          {pages
            .filter((item) =>
              item.label.toLowerCase().includes(term.toLowerCase()),
            )
            .map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSearch(false)}
              >
                <item.icon size={16} />
                <span>{item.label}</span>
              </Link>
            ))}
          {!pages.some((item) =>
            item.label.toLowerCase().includes(term.toLowerCase()),
          ) && <p className="ds-caption">No pages match that search.</p>}
        </div>
      </Modal>
    </div>
  );
}

/** Role routes, plus the component library (staff or development only). */
function routeAllowed(role: DashboardRole, pathname: string) {
  if (
    pathname === COMPONENT_LIBRARY_HREF ||
    pathname.startsWith(`${COMPONENT_LIBRARY_HREF}/`)
  )
    return componentLibraryAllowed(role);
  return dashboardRouteAllowed(role, pathname);
}

/** A rail count. The visible number pops when it changes (NumberPop). */
function NavCount({ count }: { count: { text: string; label: string } | null }) {
  if (!count) return null;
  return (
    <small className="t-notification-badge">
      <span className="sr-only">{count.label}</span>
      <span aria-hidden="true">
        <NumberPop value={count.text} />
      </span>
    </small>
  );
}

function AccountIcon({ role }: { role: DashboardRole }) {
  return (
    <Image
      className="dashboard-account-icon"
      src={`/icons/account-${role}.png`}
      width={36}
      height={36}
      alt=""
      quality={75}
    />
  );
}
function RentalToolsNav({
  role,
  pathname,
  collapsed,
  onNavigate,
}: {
  role: DashboardRole;
  pathname: string;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const [open, setOpen] = useState(
    pathname.startsWith("/dashboard/rental-tools"),
  );
  useEffect(() => {
    if (pathname.startsWith("/dashboard/rental-tools")) setOpen(true);
  }, [pathname]);
  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setOpen}
      className="dashboard-tools-nav"
    >
      <Collapsible.Trigger
        className="dashboard-nav-link"
        aria-label="Rental tools"
        title="Rental tools"
      >
        <Wrench weight="fill" />
        <span>Rental tools</span>
        <CaretDown size={11} />
      </Collapsible.Trigger>
      <Collapsible.Panel>
        <div className="dashboard-tool-items">
          {rentalToolLinks(role).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="dashboard-nav-link"
              aria-current={
                dashboardItemActive(pathname, item.href) ? "page" : undefined
              }
              title={item.label}
              onClick={onNavigate}
            >
              <item.icon size={14} weight="fill" />
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
