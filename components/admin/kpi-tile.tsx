import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { cardClass } from "./page-header";

export interface KpiTileProps {
  label: string;
  value?: string;
  /** Short supporting line, e.g. a real breakdown. Never a fabricated delta. */
  sub?: React.ReactNode;
  icon: LucideIcon;
  href?: string;
  /** Emphasize tiles that represent work waiting for an admin. */
  attention?: boolean;
  loading?: boolean;
}

export function KpiTile({ label, value, sub, icon: Icon, href, attention, loading }: KpiTileProps) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            attention ? "bg-warning/15 text-foreground" : "bg-primary/[0.07] text-primary"
          )}
          aria-hidden
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-8 w-16" />
      ) : (
        <p className="mt-1 text-[28px] font-semibold leading-9 tracking-tight text-foreground tabular-nums">{value}</p>
      )}
      {loading ? (
        <Skeleton className="mt-2 h-3.5 w-28" />
      ) : sub ? (
        <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      ) : null}
      {href ? (
        <ArrowUpRight
          className="absolute bottom-4 right-4 h-4 w-4 text-muted-foreground opacity-0 transition-opacity duration-fast group-hover:opacity-100 group-focus-visible:opacity-100"
          aria-hidden
        />
      ) : null}
    </>
  );
  const cls = cn(cardClass, "relative block p-4 sm:p-5");
  return href ? (
    <Link
      href={href}
      className={cn(cls, "lift press group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2")}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
