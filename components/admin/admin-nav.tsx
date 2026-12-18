"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const ADMIN_NAV = [
  { href: "/dashboard/admin", label: "Overview", exact: true },
  { href: "/dashboard/admin/listings", label: "Moderation" },
  { href: "/dashboard/admin/users", label: "Users" },
  { href: "/dashboard/admin/bookings", label: "Bookings" },
  { href: "/dashboard/admin/reports", label: "Reports" },
  { href: "/dashboard/admin/waitlist", label: "Waitlist" },
  { href: "/dashboard/admin/inbound", label: "Inbound" },
  { href: "/dashboard/admin/audit", label: "Audit log" },
] as const;

export function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** Horizontal, scrollable admin sub-navigation. `pathname` override exists for the gallery. */
export function AdminNav({ pathname: override, badges }: { pathname?: string; badges?: Partial<Record<string, string>> }) {
  const current = usePathname();
  const pathname = override ?? current ?? "";
  return (
    <nav aria-label="Admin sections" className="border-b border-border">
      <ul className="-mb-px flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {ADMIN_NAV.map((item) => {
          const active = isActive(pathname, item.href, "exact" in item ? item.exact : false);
          const badge = badges?.[item.href];
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-t-lg border-b-2 px-3 text-sm font-medium transition-colors duration-fast ease-standard",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                )}
              >
                {item.label}
                {badge ? (
                  <span className="rounded-full bg-primary px-1.5 py-px text-[11px] font-semibold tabular-nums text-primary-foreground">
                    {badge}
                    <span className="sr-only"> need attention</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
