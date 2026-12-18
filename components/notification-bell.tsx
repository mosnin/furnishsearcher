"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { Bell } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { NotificationList } from "@/components/notifications/notification-list";
import { cn } from "@/lib/utils";

export const formatCount = (n: number) => (n > 99 ? "99+" : String(n));

/** Small count badge pinned to the corner of an icon button. */
export function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "chip-in pointer-events-none absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground ring-2 ring-background",
        className
      )}
    >
      {formatCount(count)}
    </span>
  );
}

/**
 * Presentational bell with a lightweight popover (disclosure pattern).
 * `panel` is rendered only while open, so a connected list subscribes lazily.
 */
export function NotificationBellView({
  count,
  panel,
  defaultOpen = false,
}: {
  count: number;
  panel: ReactNode;
  /** Gallery only. */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const label = count > 0 ? `Notifications, ${formatCount(count)} unread` : "Notifications";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "press relative flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          open && "bg-muted text-foreground"
        )}
      >
        <Bell className="h-5 w-5" aria-hidden />
        <CountBadge count={count} />
      </button>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          onClick={(e) => {
            // Following a notification link closes the panel.
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
          className={cn(
            "z-50 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg",
            "animate-in fade-in-0 zoom-in-95 duration-fast ease-out-expo",
            "fixed inset-x-2 top-[68px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[380px] sm:origin-top-right"
          )}
        >
          {panel}
        </div>
      ) : null}
    </div>
  );
}

/** Connected bell: api.notifications.unreadCount + the shared compact NotificationList. */
export function NotificationBell() {
  const { isAuthenticated } = useConvexAuth();
  const count = useQuery(api.notifications.unreadCount, isAuthenticated ? {} : "skip") ?? 0;
  return <NotificationBellView count={count} panel={<NotificationList compact />} />;
}

export default NotificationBell;
