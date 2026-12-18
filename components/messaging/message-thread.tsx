"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, ArrowDown, CalendarCheck, CalendarX, Flag, Gift, Loader2, MoreHorizontal, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TypingIndicator } from "@/components/motion";
import { fmtDayHeading, fmtMessageTime, sameDay } from "@/components/bookings/format";
import { PersonAvatar } from "@/components/bookings/media";
import type { PublicUserLite } from "@/components/bookings/types";
import type { MessageLite } from "./types";

const GROUP_GAP_MS = 5 * 60_000;
const NEAR_BOTTOM_PX = 120;

type Row =
  | { type: "day"; key: string; at: number }
  | { type: "system"; key: string; message: MessageLite }
  | { type: "msg"; key: string; message: MessageLite; first: boolean; last: boolean };

function buildRows(messages: MessageLite[]): Row[] {
  const rows: Row[] = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const prev = messages[i - 1];
    const next = messages[i + 1];
    if (!prev || !sameDay(prev.createdAt, m.createdAt)) rows.push({ type: "day", key: `day-${m.createdAt}`, at: m.createdAt });
    if (m.kind === "system") {
      rows.push({ type: "system", key: m._id, message: m });
      continue;
    }
    const joins = (a?: MessageLite, b?: MessageLite) =>
      !!a && !!b && a.kind === "text" && b.kind === "text" && a.senderId === b.senderId && Math.abs(b.createdAt - a.createdAt) < GROUP_GAP_MS && sameDay(a.createdAt, b.createdAt);
    rows.push({ type: "msg", key: m._id, message: m, first: !joins(prev, m), last: !joins(m, next) });
  }
  return rows;
}

/**
 * Chronological message list with day separators, grouped bubbles, inline booking
 * event cards, read receipt and typing indicator. Owns its scroll container:
 * sticks to bottom on new messages, keeps position when older pages load at the top.
 */
export function MessageThread({
  messages,
  otherUser,
  loading = false,
  canLoadOlder = false,
  loadingOlder = false,
  onLoadOlder,
  otherTyping = false,
  onRetry,
  onReport,
  emptyHint,
  className,
}: {
  /** Oldest first. */
  messages: MessageLite[];
  otherUser: PublicUserLite | null;
  loading?: boolean;
  canLoadOlder?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => void;
  otherTyping?: boolean;
  onRetry?: (m: MessageLite) => void;
  onReport?: (m: MessageLite) => void;
  emptyHint?: ReactNode;
  className?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const topSentinel = useRef<HTMLDivElement>(null);
  const prevFirst = useRef<string | null>(null);
  const prevLast = useRef<string | null>(null);
  const prevHeight = useRef(0);
  const nearBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const rows = buildRows(messages);
  const lastMine = [...messages].reverse().find((m) => m.mine && m.kind === "text" && !m.pending && !m.failed);
  const firstId = messages[0]?._id ?? null;
  const lastId = messages[messages.length - 1]?._id ?? null;

  // Scroll management runs before paint to avoid jumps.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const last = messages[messages.length - 1];
    if (prevLast.current === null && lastId) {
      el.scrollTop = el.scrollHeight; // first render with data
    } else if (firstId !== prevFirst.current && lastId === prevLast.current) {
      el.scrollTop += el.scrollHeight - prevHeight.current; // older page prepended
    } else if (lastId !== prevLast.current) {
      if (nearBottom.current || last?.mine) el.scrollTo({ top: el.scrollHeight, behavior: prevLast.current ? "smooth" : "auto" });
      else setShowJump(true);
    }
    prevFirst.current = firstId;
    prevLast.current = lastId;
    prevHeight.current = el.scrollHeight;
  }, [firstId, lastId, messages]);

  // Keep the typing indicator visible if we're at the bottom.
  useEffect(() => {
    const el = scroller.current;
    if (otherTyping && el && nearBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [otherTyping]);

  // Load older when the top sentinel scrolls into view.
  useEffect(() => {
    const root = scroller.current;
    const target = topSentinel.current;
    if (!root || !target || !canLoadOlder || !onLoadOlder) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && !loadingOlder && onLoadOlder(), { root, rootMargin: "200px 0px 0px 0px" });
    io.observe(target);
    return () => io.disconnect();
  }, [canLoadOlder, loadingOlder, onLoadOlder]);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (nearBottom.current && showJump) setShowJump(false);
  }

  return (
    <div className={cn("relative min-h-0 flex-1", className)}>
      <div
        ref={scroller}
        onScroll={onScroll}
        className="h-full overflow-y-auto overscroll-contain px-3 py-4 sm:px-6"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label={`Conversation with ${otherUser?.name ?? "member"}`}
      >
        <div ref={topSentinel} aria-hidden className="h-px" />
        {canLoadOlder && (
          <div className="flex justify-center pb-3">
            <button
              type="button"
              onClick={onLoadOlder}
              disabled={loadingOlder}
              className="press inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-background px-3 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
              {loadingOlder ? "Loading earlier messages" : "Load earlier messages"}
            </button>
          </div>
        )}
        {loading ? (
          <ThreadSkeleton />
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">{emptyHint ?? "No messages yet. Say hello."}</div>
        ) : (
          <div className="mx-auto max-w-3xl">
            {rows.map((r) => {
              if (r.type === "day")
                return (
                  <div key={r.key} className="my-4 flex items-center gap-3" role="separator">
                    <span className="h-px flex-1 bg-border" />
                    <span className="text-xs font-medium text-muted-foreground">{fmtDayHeading(r.at)}</span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                );
              if (r.type === "system") return <SystemEventCard key={r.key} message={r.message} />;
              return (
                <Bubble
                  key={r.key}
                  message={r.message}
                  first={r.first}
                  last={r.last}
                  otherUser={otherUser}
                  seen={lastMine?._id === r.message._id && r.message.read}
                  onRetry={onRetry}
                  onReport={onReport}
                />
              );
            })}
            {otherTyping && (
              <div className="mt-2 flex items-end gap-2">
                <PersonAvatar name={otherUser?.name} src={otherUser?.avatar} size="sm" />
                <TypingIndicator label={`${otherUser?.name ?? "They"} is typing`} />
              </div>
            )}
          </div>
        )}
      </div>
      {showJump && (
        <button
          type="button"
          onClick={() => {
            scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
            setShowJump(false);
          }}
          className="press chip-in absolute bottom-3 left-1/2 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
          New messages
        </button>
      )}
    </div>
  );
}

function Bubble({
  message: m,
  first,
  last,
  otherUser,
  seen,
  onRetry,
  onReport,
}: {
  message: MessageLite;
  first: boolean;
  last: boolean;
  otherUser: PublicUserLite | null;
  seen: boolean;
  onRetry?: (m: MessageLite) => void;
  onReport?: (m: MessageLite) => void;
}) {
  const mine = m.mine;
  return (
    <div className={cn("group flex items-end gap-2", first ? "mt-3" : "mt-0.5", mine ? "justify-end" : "justify-start")}>
      {!mine && (
        <span className="w-8 shrink-0">{last && <PersonAvatar name={otherUser?.name} src={otherUser?.avatar} size="sm" />}</span>
      )}
      {mine && !m.pending && !m.failed && <span className="sr-only">You:</span>}
      <div className={cn("flex max-w-[80%] flex-col sm:max-w-[70%]", mine ? "items-end" : "items-start")}>
        <div className="flex items-center gap-1">
          {!mine && onReport && !m.pending && (
            <span className="order-last">
              <MessageMenu onReport={() => onReport(m)} />
            </span>
          )}
          <div
            className={cn(
              "whitespace-pre-wrap break-words px-3.5 py-2 text-[15px] leading-snug",
              mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
              "rounded-2xl",
              mine ? (first ? "" : "rounded-tr-md") + (last ? "" : " rounded-br-md") : (first ? "" : "rounded-tl-md") + (last ? "" : " rounded-bl-md"),
              m.pending && "opacity-70",
              m.failed && "bg-destructive/10 text-foreground ring-1 ring-destructive/30"
            )}
          >
            {m.content}
          </div>
        </div>
        {(last || m.pending || m.failed) && (
          <p className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
            {m.failed ? (
              <>
                <AlertCircle className="h-3 w-3 text-destructive" aria-hidden />
                <span>Not sent.</span>
                {onRetry && (
                  <button type="button" onClick={() => onRetry(m)} className="font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    Retry
                  </button>
                )}
              </>
            ) : m.pending ? (
              <span>Sending…</span>
            ) : (
              <>
                <time dateTime={new Date(m.createdAt).toISOString()}>{fmtMessageTime(m.createdAt)}</time>
                {seen && <span aria-label="Seen by recipient">· Seen</span>}
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function MessageMenu({ onReport }: { onReport: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Message options"
        className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity duration-fast hover:bg-muted focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-60"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={onReport} className="text-destructive focus:text-destructive">
          <Flag className="mr-2 h-4 w-4" aria-hidden />
          Report message
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SystemIcon({ content }: { content: string }) {
  const c = content.toLowerCase();
  const cls = "h-4 w-4";
  if (c.startsWith("special offer")) return <Gift className={cls} aria-hidden />;
  if (c.includes("cancel") || c.includes("declin") || c.includes("withdr") || c.includes("expired")) return <CalendarX className={cls} aria-hidden />;
  if (c.includes("review")) return <Star className={cls} aria-hidden />;
  return <CalendarCheck className={cls} aria-hidden />;
}

/** Booking lifecycle events posted by the server (kind: "system") rendered as inline cards. */
export function SystemEventCard({ message: m }: { message: MessageLite }) {
  const [head, ...rest] = m.content.split("\n");
  const body = rest.join("\n").trim();
  return (
    <div className="my-4 flex justify-center">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-3.5 shadow-sm">
        <div className="flex gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
            <SystemIcon content={m.content} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">{head}</p>
            {body && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{body}</p>}
            <div className="mt-2 flex items-center justify-between gap-2">
              <time className="text-[11px] text-muted-foreground" dateTime={new Date(m.createdAt).toISOString()}>
                {fmtMessageTime(m.createdAt)}
              </time>
              {m.bookingId && (
                <Link href={`/dashboard/bookings/${m.bookingId}`} className="inline-flex min-h-9 items-center text-xs font-medium text-primary underline-offset-4 hover:underline">
                  View booking
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThreadSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-3" aria-busy="true" aria-label="Loading messages">
      <div className="flex items-end gap-2">
        <Skeleton className="h-8 w-8 rounded-full" />
        <Skeleton className="h-10 w-56 rounded-2xl" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-44 rounded-2xl" />
      </div>
      <div className="flex items-end gap-2">
        <Skeleton className="h-8 w-8 rounded-full" />
        <Skeleton className="h-16 w-64 rounded-2xl" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-52 rounded-2xl" />
      </div>
    </div>
  );
}
