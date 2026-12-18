"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, usePaginatedQuery } from "convex/react";
import { format } from "date-fns";
import {
  Bell,
  BellOff,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  Check,
  CheckCheck,
  Gift,
  Home,
  Loader2,
  MessageSquare,
  Star,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { fmtAgo, fmtDayHeading, sameDay } from "@/components/bookings/format";

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
  read: boolean;
  createdAt: number;
}

const ICONS: Record<string, LucideIcon> = {
  message: MessageSquare,
  booking_offered: Gift,
  booking_cancelled: CalendarX,
  booking_declined: CalendarX,
  booking_withdrawn: CalendarX,
  booking_expired: CalendarX,
  unavailable: CalendarX,
  booking_requested: CalendarClock,
  stay_started: CalendarClock,
};

function iconKey(type: string): string {
  if (ICONS[type]) return type;
  if (type.startsWith("booking") || type === "booked") return "booking";
  if (type.startsWith("review")) return "review";
  if (type.startsWith("listing")) return "listing";
  return "default";
}

function NotificationIcon({ type }: { type: string }) {
  const key = iconKey(type);
  const cls = "h-4 w-4";
  if (key === "booking") return <CalendarCheck className={cls} aria-hidden />;
  if (key === "review") return <Star className={cls} aria-hidden />;
  if (key === "listing") return <Home className={cls} aria-hidden />;
  if (key === "default") return <Bell className={cls} aria-hidden />;
  const Known = ICONS[key];
  return <Known className={cls} aria-hidden />;
}

/** Only follow in-app links (server writes relative paths). */
const safeHref = (link?: string) => (link && link.startsWith("/") && !link.startsWith("//") ? link : undefined);

function Row({ n, compact, onOpen, onMarkRead }: { n: NotificationItem; compact: boolean; onOpen: (n: NotificationItem) => void; onMarkRead: (n: NotificationItem) => void }) {
  const href = safeHref(n.link);
  const content = (
    <>
      <span className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full", n.read ? "bg-muted text-muted-foreground" : "bg-secondary text-primary")}>
        <NotificationIcon type={n.type} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", n.read ? "text-foreground" : "font-semibold text-foreground")}>{n.title}</span>
        {n.body && <span className={cn("block break-words text-sm text-muted-foreground", compact ? "line-clamp-1" : "line-clamp-2")}>{n.body}</span>}
        <span className="mt-0.5 block text-xs text-muted-foreground">
          <time dateTime={new Date(n.createdAt).toISOString()} title={format(n.createdAt, "PPpp")}>
            {fmtAgo(n.createdAt)}
          </time>
        </span>
      </span>
    </>
  );
  const rowClass = cn(
    "flex min-w-0 flex-1 items-start gap-3 rounded-lg p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    href && "hover:bg-muted/60"
  );
  return (
    <div className={cn("group relative flex items-start gap-1", !n.read && "bg-primary/[0.03]")}>
      {href ? (
        <Link href={href} onClick={() => onOpen(n)} className={rowClass}>
          {content}
        </Link>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
      <div className="flex shrink-0 items-center gap-1 py-3 pr-2">
        {!n.read && (
          <>
            <span className="h-2 w-2 rounded-full bg-primary group-hover:hidden group-focus-within:hidden">
              <span className="sr-only">Unread</span>
            </span>
            <button
              type="button"
              onClick={() => onMarkRead(n)}
              aria-label={`Mark "${n.title}" as read`}
              className="press hidden h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:flex group-focus-within:flex [@media(hover:none)]:flex"
            >
              <Check className="h-4 w-4" aria-hidden />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Presentational notification list. Full mode groups by day; compact mode fits a dropdown. */
export function NotificationListView({
  items,
  compact = false,
  canLoadMore = false,
  loadingMore = false,
  onLoadMore,
  onOpen,
  onMarkRead,
  onMarkAllRead,
  markingAll = false,
}: {
  /** undefined = loading */
  items: NotificationItem[] | undefined;
  compact?: boolean;
  canLoadMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onOpen: (n: NotificationItem) => void;
  onMarkRead: (n: NotificationItem) => void;
  onMarkAllRead: () => void;
  markingAll?: boolean;
}) {
  const unread = items?.filter((n) => !n.read).length ?? 0;

  const header = (
    <div className={cn("flex items-center justify-between gap-2", compact ? "border-b border-border px-3 py-2.5" : "")}>
      {compact ? (
        <p className="text-sm font-semibold text-foreground">Notifications</p>
      ) : (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {items === undefined ? "\u00a0" : unread ? `${unread} unread` : "You're all caught up"}
        </p>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onMarkAllRead}
        disabled={!unread || markingAll}
        className="press min-h-11 gap-1.5 text-primary hover:text-primary sm:min-h-0"
      >
        {markingAll ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCheck className="h-4 w-4" aria-hidden />}
        Mark all read
      </Button>
    </div>
  );

  let body: React.ReactNode;
  if (items === undefined) {
    body = (
      <ul className={cn("space-y-1", compact ? "p-1" : "")} aria-busy="true" aria-label="Loading notifications">
        {Array.from({ length: compact ? 4 : 6 }).map((_, i) => (
          <li key={i} className="flex gap-3 p-3">
            <Skeleton className="h-9 w-9 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-16" />
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (!items.length) {
    body = (
      <div className={cn("flex flex-col items-center text-center", compact ? "px-4 py-8" : "rounded-xl border border-dashed border-border bg-card px-6 py-12")}>
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
          <BellOff className="h-5 w-5" aria-hidden />
        </span>
        <p className="text-[15px] font-semibold text-foreground">No notifications yet</p>
        <p className="mt-1 max-w-xs text-sm text-muted-foreground">Booking updates, messages and reviews will show up here.</p>
      </div>
    );
  } else if (compact) {
    body = (
      <ul className="max-h-96 divide-y divide-border overflow-y-auto">
        {items.map((n) => (
          <li key={n._id}>
            <Row n={n} compact onOpen={onOpen} onMarkRead={onMarkRead} />
          </li>
        ))}
      </ul>
    );
  } else {
    const groups: { at: number; rows: NotificationItem[] }[] = [];
    for (const n of items) {
      const g = groups[groups.length - 1];
      if (g && sameDay(g.at, n.createdAt)) g.rows.push(n);
      else groups.push({ at: n.createdAt, rows: [n] });
    }
    body = (
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.at} aria-label={fmtDayHeading(g.at)}>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{fmtDayHeading(g.at)}</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              {g.rows.map((n) => (
                <li key={n._id}>
                  <Row n={n} compact={false} onOpen={onOpen} onMarkRead={onMarkRead} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {canLoadMore && (
          <div className="flex justify-center">
            <Button variant="outline" onClick={onLoadMore} disabled={loadingMore} className="press min-h-11 sm:min-h-0">
              {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
              Show older
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={cn(compact ? "w-full" : "space-y-4")}>
      {header}
      {body}
      {compact && items !== undefined && items.length > 0 && (
        <div className="border-t border-border p-1">
          <Link
            href="/dashboard/notifications"
            className="flex min-h-11 items-center justify-center rounded-md text-sm font-medium text-primary hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

/**
 * Connected notification list (api.notifications.list). The navbar bell renders
 * `<NotificationList compact />` in its dropdown; /dashboard/notifications renders the full list.
 */
export function NotificationList({ compact = false }: { compact?: boolean }) {
  const { results, status, loadMore } = usePaginatedQuery(api.notifications.list, {}, { initialNumItems: compact ? 8 : 25 });
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const [markingAll, setMarkingAll] = useState(false);

  const read = (n: NotificationItem) => {
    if (n.read) return;
    markRead({ id: n._id as Id<"notifications"> }).catch((err) => toast.error(errorMessage(err)));
  };

  async function onMarkAllRead() {
    setMarkingAll(true);
    try {
      // Server marks in batches of 200; keep going while it reports more (bounded).
      for (let i = 0; i < 10; i++) {
        const r = await markAllRead({});
        if (!r.more) break;
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <NotificationListView
      items={status === "LoadingFirstPage" ? undefined : results}
      compact={compact}
      canLoadMore={!compact && (status === "CanLoadMore" || status === "LoadingMore")}
      loadingMore={status === "LoadingMore"}
      onLoadMore={() => loadMore(25)}
      onOpen={read}
      onMarkRead={read}
      onMarkAllRead={onMarkAllRead}
      markingAll={markingAll}
    />
  );
}

export default NotificationList;
