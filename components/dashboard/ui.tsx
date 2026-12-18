import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export { PageHeader, PageContainer } from "@/components/bookings/page-header";
export { EmptyState, ErrorState } from "@/components/bookings/empty-state";

/** The one card style for dashboard surfaces. */
export const cardClass = "rounded-xl border border-border bg-card shadow-sm";

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  id,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn(cardClass, className)} aria-labelledby={title && id ? `${id}-title` : undefined}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && (
              <h2 id={id ? `${id}-title` : undefined} className="text-[15px] font-semibold text-foreground">
                {title}
              </h2>
            )}
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cn("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <div className={cn(cardClass, "p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        {Icon && <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />}
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Small numeric badge for nav items (caps at 99+). */
export function CountBadge({ count, className, label }: { count: number; className?: string; label?: string }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold leading-none text-primary-foreground tabular-nums",
        className
      )}
      aria-label={label ? `${count} ${label}` : undefined}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Tinted callout (info / warning / danger / success) with an icon. */
export function Callout({
  tone = "info",
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  icon?: LucideIcon;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const tones = {
    info: "border-primary/15 bg-secondary text-foreground",
    warning: "border-warning/40 bg-warning/10 text-foreground",
    danger: "border-destructive/30 bg-destructive/5 text-foreground",
    success: "border-success/30 bg-success/10 text-foreground",
  } as const;
  const iconTone = { info: "text-primary", warning: "text-warning", danger: "text-destructive", success: "text-success" }[tone];
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn("flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start", tones[tone], className)}
    >
      {Icon && <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", iconTone)} aria-hidden />}
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn("text-muted-foreground", title && "mt-0.5")}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
