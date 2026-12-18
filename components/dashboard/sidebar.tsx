import Link from "next/link";
import { Home } from "lucide-react";
import type { ReactNode } from "react";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { CountBadge } from "./ui";
import { activeKey, type BadgeKey, type NavSection } from "./nav";

export type BadgeCounts = Partial<Record<BadgeKey, number>>;

/** Presentational sidebar navigation (used by the desktop rail and the mobile "More" sheet). */
export function SidebarNav({
  sections,
  pathname,
  badges = {},
  onNavigate,
}: {
  sections: NavSection[];
  pathname: string;
  badges?: BadgeCounts;
  onNavigate?: () => void;
}) {
  const active = activeKey(
    sections.flatMap((s) => s.items),
    pathname
  );
  return (
    <nav aria-label="Dashboard" className="space-y-5">
      {sections.map((section) => (
        <div key={section.label}>
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{section.label}</p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = item.key === active;
              const count = item.badge ? badges[item.badge] ?? 0 : 0;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors duration-fast md:min-h-[40px]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="flex-1 truncate">{item.label}</span>
                    {count > 0 && (
                      <CountBadge
                        count={count}
                        label={item.badge === "reservations" ? "pending" : "unread"}
                        className={isActive ? "bg-primary-foreground text-primary" : undefined}
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function BrandLink({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Home className="h-4 w-4" aria-hidden />
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-primary">{SITE.name}</span>
    </Link>
  );
}

/** Full sidebar column: brand, nav, footer slot (role switcher + account). */
export function SidebarPanel({
  sections,
  pathname,
  badges,
  footer,
  onNavigate,
  showBrand = true,
}: {
  sections: NavSection[];
  pathname: string;
  badges?: BadgeCounts;
  footer?: ReactNode;
  onNavigate?: () => void;
  showBrand?: boolean;
}) {
  return (
    <div className="flex h-full flex-col">
      {showBrand && (
        <div className="flex h-16 shrink-0 items-center border-b border-border px-4">
          <BrandLink />
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <SidebarNav sections={sections} pathname={pathname} badges={badges} onNavigate={onNavigate} />
      </div>
      {footer && <div className="shrink-0 border-t border-border p-3">{footer}</div>}
    </div>
  );
}
