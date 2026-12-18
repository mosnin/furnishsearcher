"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Archive, Inbox, MessageSquare, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtListTime } from "@/components/bookings/format";
import { ListingThumb, PersonAvatar } from "@/components/bookings/media";
import { StatusBadge } from "@/components/bookings/status-badge";
import { EmptyState } from "@/components/bookings/empty-state";
import type { ConversationLite } from "./types";

export type InboxFilter = "inbox" | "archived";

/** Left pane of the inbox. Selection is URL-driven (?conv=) so back/forward and deep links work. */
export function ConversationList({
  conversations,
  selectedId,
  filter,
  onFilterChange,
  hrefFor = (id) => `/dashboard/messages?conv=${id}`,
  className,
}: {
  /** undefined = loading */
  conversations: ConversationLite[] | undefined;
  selectedId: string | null;
  filter: InboxFilter;
  onFilterChange: (f: InboxFilter) => void;
  hrefFor?: (id: string) => string;
  className?: string;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle || !conversations) return conversations;
    return conversations.filter((c) =>
      [c.otherUser?.name, c.listing?.title, c.listing?.city, c.lastMessage].some((s) => s?.toLowerCase().includes(needle))
    );
  }, [conversations, q]);
  const unreadCount = conversations?.filter((c) => c.unread).length ?? 0;

  return (
    <div className={cn("flex h-full min-h-0 flex-col bg-card", className)}>
      <div className="space-y-3 border-b border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            Messages
            {unreadCount > 0 && filter === "inbox" && (
              <span className="ml-2 rounded-full bg-primary px-2 py-0.5 align-middle text-[11px] font-semibold text-primary-foreground">{unreadCount}</span>
            )}
          </h1>
          <div role="group" aria-label="Show conversations" className="inline-flex rounded-lg bg-muted p-0.5">
            {(["inbox", "archived"] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => onFilterChange(f)}
                className={cn(
                  "press inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  filter === f ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {f === "inbox" ? <Inbox className="h-3.5 w-3.5" aria-hidden /> : <Archive className="h-3.5 w-3.5" aria-hidden />}
                {f === "inbox" ? "Inbox" : "Archived"}
              </button>
            ))}
          </div>
        </div>
        <label className="relative block">
          <span className="sr-only">Search conversations</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or listing"
            className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {shown === undefined ? (
          <ConversationListSkeleton />
        ) : shown.length === 0 ? (
          <div className="p-4">
            {q ? (
              <EmptyState icon={Search} title="No matches" description="Try a different name or listing." />
            ) : filter === "archived" ? (
              <EmptyState icon={Archive} title="Nothing archived" description="Archived conversations move back to your inbox when a new message arrives." />
            ) : (
              <EmptyState
                icon={MessageSquare}
                title="No conversations yet"
                description="Message a host from any listing to ask questions or plan your stay."
                action={
                  <Link href="/search" className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 press">
                    Browse homes
                  </Link>
                }
              />
            )}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((c) => (
              <li key={c._id}>
                <ConversationRow conversation={c} selected={c._id === selectedId} href={hrefFor(c._id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ConversationRow({ conversation: c, selected, href }: { conversation: ConversationLite; selected: boolean; href: string }) {
  const mineLast = c.lastSenderId && c.otherUser ? c.lastSenderId !== c.otherUser._id : false;
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "relative flex gap-3 px-4 py-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        selected ? "bg-secondary" : "hover:bg-muted/60"
      )}
    >
      {selected && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
      <PersonAvatar name={c.otherUser?.name} src={c.otherUser?.avatar} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={cn("truncate text-sm", c.unread ? "font-semibold text-foreground" : "font-medium text-foreground")}>
            {c.otherUser?.name ?? "Member"}
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">{c.myRole === "host" ? "Guest" : "Host"}</span>
          </p>
          <time className={cn("shrink-0 text-xs tabular-nums", c.unread ? "font-medium text-foreground" : "text-muted-foreground")} dateTime={new Date(c.lastMessageAt).toISOString()}>
            {fmtListTime(c.lastMessageAt)}
          </time>
        </div>
        <div className="mt-0.5 flex items-center gap-1.5">
          <ListingThumb src={c.listing?.photo} alt="" sizes="20px" className="h-4 w-5 shrink-0 rounded-sm" />
          <p className="truncate text-xs text-muted-foreground">{c.listing?.title ?? "Listing removed"}</p>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <p className={cn("line-clamp-1 flex-1 text-sm", c.unread ? "text-foreground" : "text-muted-foreground")}>
            {mineLast && <span className="text-muted-foreground">You: </span>}
            {c.lastMessage || "No messages yet"}
          </p>
          {c.unread && (
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary">
              <span className="sr-only">Unread</span>
            </span>
          )}
        </div>
        {c.activeBooking && <StatusBadge status={c.activeBooking.status} size="xs" className="mt-1.5" />}
      </div>
    </Link>
  );
}

export function ConversationListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul aria-busy="true" aria-label="Loading conversations" className="divide-y divide-border">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex gap-3 px-4 py-3.5">
          <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-10" />
            </div>
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-3.5 w-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}
