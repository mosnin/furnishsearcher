import Link from "next/link";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { activeKey, type NavItem } from "./nav";
import type { BadgeCounts } from "./sidebar";

/**
 * Bottom tab bar for phones. Four primary destinations plus "More", which opens
 * the full navigation sheet. Items are keyed by `key`, never by href.
 */
export function MobileNav({
  items,
  pathname,
  badges = {},
  onMore,
  moreActive = false,
}: {
  items: NavItem[];
  pathname: string;
  badges?: BadgeCounts;
  onMore: () => void;
  moreActive?: boolean;
}) {
  const active = activeKey(items, pathname);
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.key === active;
          const count = item.badge ? badges[item.badge] ?? 0 : 0;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "press flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-fast",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden />
                  {count > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 min-w-[1.1rem] rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-[1.1rem] text-primary-foreground ring-2 ring-background">
                      {count > 99 ? "99+" : count}
                      <span className="sr-only"> {item.badge === "reservations" ? "pending" : "unread"}</span>
                    </span>
                  )}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onMore}
            aria-haspopup="dialog"
            className={cn(
              "press flex min-h-[56px] w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-fast",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              moreActive ? "text-primary" : "text-muted-foreground"
            )}
          >
            <Menu className="h-5 w-5" aria-hidden />
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

export default MobileNav;
