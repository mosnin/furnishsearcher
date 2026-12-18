import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Bell,
  Bookmark,
  Building2,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  CreditCard,
  Heart,
  LayoutDashboard,
  MessageSquare,
  Plane,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";

export type DashRole = "tenant" | "landlord" | "admin";
export type BadgeKey = "messages" | "notifications" | "reservations";

export interface NavItem {
  /** Stable React key (never the href: two items may share one). */
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: BadgeKey;
  /** Extra paths (regex) that should mark this item active. */
  match?: RegExp;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

const guestItems: NavItem[] = [
  { key: "guest-overview", label: "Overview", href: "/dashboard/tenant", icon: LayoutDashboard },
  { key: "trips", label: "Trips", href: "/dashboard/trips", icon: Plane },
  { key: "saved", label: "Saved", href: "/dashboard/tenant/saved", icon: Heart },
  { key: "searches", label: "Searches", href: "/dashboard/tenant/searches", icon: Bookmark },
];

function hostItems(calendarHref: string): NavItem[] {
  return [
    { key: "host-overview", label: "Overview", href: "/dashboard/landlord", icon: LayoutDashboard },
    { key: "reservations", label: "Reservations", href: "/dashboard/reservations", icon: CalendarRange, badge: "reservations" },
    { key: "listings", label: "Listings", href: "/dashboard/landlord/listings", icon: Building2 },
    {
      key: "calendar",
      label: "Calendar",
      href: calendarHref,
      icon: CalendarDays,
      match: /^\/dashboard\/landlord\/(calendar|listings\/[^/]+\/availability)/,
    },
    { key: "analytics", label: "Analytics", href: "/dashboard/landlord/analytics", icon: BarChart3 },
    { key: "requests", label: "Requests", href: "/dashboard/landlord/requests", icon: ClipboardList },
  ];
}

const inboxItems: NavItem[] = [
  { key: "messages", label: "Messages", href: "/dashboard/messages", icon: MessageSquare, badge: "messages" },
  { key: "notifications", label: "Notifications", href: "/dashboard/notifications", icon: Bell, badge: "notifications" },
];

const accountItems: NavItem[] = [
  { key: "profile", label: "Profile", href: "/dashboard/profile", icon: User },
  { key: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings },
];

const billingItem: NavItem = { key: "billing", label: "Billing", href: "/dashboard/landlord/billing", icon: CreditCard };
const adminItem: NavItem = { key: "admin", label: "Admin", href: "/dashboard/admin", icon: ShieldCheck };

/** Sidebar sections for a role. Admins get the admin console plus the hosting tools. */
export function navSections(role: DashRole, opts: { calendarHref?: string } = {}): NavSection[] {
  const calendarHref = opts.calendarHref ?? "/dashboard/landlord/calendar";
  if (role === "tenant") {
    return [
      { label: "Traveling", items: guestItems },
      { label: "Inbox", items: inboxItems },
      { label: "Account", items: accountItems },
    ];
  }
  const sections: NavSection[] = [
    { label: "Hosting", items: hostItems(calendarHref) },
    { label: "Inbox", items: inboxItems },
    { label: "Account", items: [...accountItems, billingItem] },
  ];
  if (role === "admin") sections.unshift({ label: "Admin", items: [adminItem] });
  return sections;
}

/** Up to four primary destinations for the mobile bottom bar (a fifth "More" opens the full menu). */
export function mobilePrimary(role: DashRole, opts: { calendarHref?: string } = {}): NavItem[] {
  if (role === "tenant") return [guestItems[0], guestItems[1], guestItems[2], inboxItems[0]];
  const host = hostItems(opts.calendarHref ?? "/dashboard/landlord/calendar");
  if (role === "admin") return [adminItem, host[1], host[2], inboxItems[0]];
  return [host[0], host[1], host[2], inboxItems[0]];
}

/** The single active item: an explicit `match` wins, then the longest href prefix. */
export function activeKey(items: NavItem[], pathname: string): string | null {
  const explicit = items.find((i) => i.match?.test(pathname));
  if (explicit) return explicit.key;
  let best: NavItem | null = null;
  for (const item of items) {
    const hit = pathname === item.href || pathname.startsWith(item.href + "/");
    if (hit && (!best || item.href.length > best.href.length)) best = item;
  }
  return best?.key ?? null;
}

export function overviewHref(role: DashRole) {
  return role === "admin" ? "/dashboard/admin" : role === "landlord" ? "/dashboard/landlord" : "/dashboard/tenant";
}
