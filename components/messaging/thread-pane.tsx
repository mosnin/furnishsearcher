"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { Archive, ArchiveRestore, Flag, Gift, MoreVertical, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useRealtimeChannel } from "@/hooks/use-realtime-channel";
import { errorMessage } from "@/lib/errors";
import { MessageThread } from "./message-thread";
import { BookingContextBar, ThreadHeader } from "./thread-header";
import { Composer } from "./composer";
import { QuickRepliesButton } from "./quick-replies";
import { SpecialOfferDialog } from "./special-offer-dialog";
import { ReportDialog } from "./report-dialog";
import type { MessageLite } from "./types";

const PAGE = 30;

type LocalMessage = MessageLite & { pending?: boolean; failed?: boolean };

/** Connected thread: header, booking context, paginated history, realtime decorations and composer. */
export function ThreadPane({ conversationId, onBack }: { conversationId: string; onBack?: () => void }) {
  const id = conversationId as Id<"conversations">;
  const conv = useQuery(api.messages.get, { conversationId: id });
  const { results, status, loadMore } = usePaginatedQuery(api.messages.getMessages, { conversationId: id }, { initialNumItems: PAGE });
  const send = useMutation(api.messages.send);
  const markRead = useMutation(api.messages.markRead);
  const archive = useMutation(api.messages.archive);
  const rt = useRealtimeChannel(conversationId);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [local, setLocal] = useState<LocalMessage[]>([]);
  const [offerOpen, setOfferOpen] = useState(false);
  const [report, setReport] = useState<{ type: "user" | "message"; id: string; subject: string } | null>(null);

  // Per-conversation UI state resets because the inbox keys this component by conversation id.

  const messages = useMemo<MessageLite[]>(() => {
    const server = [...results].reverse() as MessageLite[];
    return local.length ? [...server, ...local] : server;
  }, [results, local]);

  // Mark read whenever the visible thread has unread incoming messages (fixes audit: messages
  // arriving while open stayed unread). Only while the tab is visible.
  const marking = useRef(false);
  const unread = conv?.unread ?? false;
  const latestId = results[0]?._id;
  useEffect(() => {
    const run = () => {
      if (!unread || marking.current || document.visibilityState !== "visible") return;
      marking.current = true;
      markRead({ conversationId: id })
        .catch(() => undefined)
        .finally(() => {
          marking.current = false;
        });
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => document.removeEventListener("visibilitychange", run);
  }, [unread, latestId, id, markRead]);

  const deliver = useCallback(
    async (content: string, tempId: string) => {
      try {
        await send({ conversationId: id, content });
        // Convex has applied the new query result by the time the mutation resolves.
        setLocal((l) => l.filter((m) => m._id !== tempId));
      } catch (err) {
        setLocal((l) => l.map((m) => (m._id === tempId ? { ...m, pending: false, failed: true } : m)));
        toast.error(errorMessage(err));
      }
    },
    [id, send]
  );

  async function onSend() {
    const content = draft.trim();
    if (!content) return;
    const tempId = `local-${Date.now()}`;
    setLocal((l) => [...l, { _id: tempId, senderId: "me", content, createdAt: Date.now(), read: false, kind: "text", mine: true, pending: true }]);
    setDraft("");
    setSending(true);
    await deliver(content, tempId);
    setSending(false);
  }

  function onRetry(m: MessageLite) {
    setLocal((l) => l.map((x) => (x._id === m._id ? { ...x, pending: true, failed: false } : x)));
    void deliver(m.content, m._id);
  }

  async function toggleArchive() {
    if (!conv) return;
    try {
      await archive({ conversationId: id, archived: !conv.archived });
      toast.success(conv.archived ? "Moved to inbox" : "Conversation archived");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  if (conv === undefined) return <ThreadPaneSkeleton />;
  if (conv === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-[15px] font-semibold text-foreground">Conversation not found</p>
        <p className="max-w-xs text-sm text-muted-foreground">It may have been removed, or you don&apos;t have access to it.</p>
        <Link href="/dashboard/messages" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Back to messages
        </Link>
      </div>
    );
  }

  const isHost = conv.myRole === "host";
  const booking = conv.activeBooking;
  const canOffer = isHost && !!conv.listing && (!booking || !["confirmed", "active", "offered"].includes(booking.status));
  const other = conv.otherUser;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <ThreadHeader
        conversation={conv}
        realtime={rt.enabled}
        online={rt.otherOnline}
        typing={rt.otherTyping}
        onBack={onBack}
        menu={
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Conversation options"
              className="press flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MoreVertical className="h-5 w-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {!isHost && other && (
                <DropdownMenuItem asChild>
                  <Link href={`/landlords/${other._id}`}>
                    <UserRound className="mr-2 h-4 w-4" aria-hidden />
                    View host profile
                  </Link>
                </DropdownMenuItem>
              )}
              {canOffer && (
                <DropdownMenuItem onSelect={() => setOfferOpen(true)}>
                  <Gift className="mr-2 h-4 w-4" aria-hidden />
                  Send special offer
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={toggleArchive}>
                {conv.archived ? <ArchiveRestore className="mr-2 h-4 w-4" aria-hidden /> : <Archive className="mr-2 h-4 w-4" aria-hidden />}
                {conv.archived ? "Move to inbox" : "Archive"}
              </DropdownMenuItem>
              {other && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => setReport({ type: "user", id: other._id, subject: other.name })}
                    className="text-destructive focus:text-destructive"
                  >
                    <Flag className="mr-2 h-4 w-4" aria-hidden />
                    Report {other.name}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <BookingContextBar
        conversation={conv}
        offerAction={
          canOffer ? (
            <button
              type="button"
              onClick={() => setOfferOpen(true)}
              className="press hidden min-h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:inline-flex"
            >
              <Gift className="h-4 w-4" aria-hidden />
              Special offer
            </button>
          ) : null
        }
      />
      <MessageThread
        messages={messages}
        otherUser={other}
        loading={status === "LoadingFirstPage"}
        canLoadOlder={status === "CanLoadMore" || status === "LoadingMore"}
        loadingOlder={status === "LoadingMore"}
        onLoadOlder={() => status === "CanLoadMore" && loadMore(PAGE)}
        otherTyping={rt.otherTyping}
        onRetry={onRetry}
        onReport={(m) => setReport({ type: "message", id: m._id, subject: "this message" })}
        emptyHint={isHost ? "No messages yet." : "Introduce yourself and share your dates to get started."}
      />
      <Composer
        value={draft}
        onChange={setDraft}
        onSend={onSend}
        sending={sending}
        onTyping={rt.notifyTyping}
        tools={isHost ? <QuickRepliesButton onInsert={(body) => setDraft((d) => (d.trim() ? `${d.trimEnd()}\n\n${body}` : body))} /> : null}
        placeholder={`Message ${other?.name ?? ""}`.trim()}
      />
      {canOffer && (
        <SpecialOfferDialog
          conversationId={conv._id}
          listingId={conv.listingId}
          defaultRate={conv.listing?.price}
          guestName={other?.name}
          open={offerOpen}
          onOpenChange={setOfferOpen}
        />
      )}
      <ReportDialog
        targetType={report?.type ?? "user"}
        targetId={report?.id ?? null}
        subject={report?.subject ?? ""}
        open={report !== null}
        onOpenChange={(o) => !o && setReport(null)}
      />
    </div>
  );
}

export function ThreadPaneSkeleton() {
  return (
    <div className="flex h-full flex-col" aria-busy="true" aria-label="Loading conversation">
      <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
        <Skeleton className="h-10 w-10 rounded-full" />
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
      <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
        <Skeleton className="h-10 w-14 rounded-md" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3 w-32" />
        </div>
      </div>
      <div className="flex-1" />
      <div className="border-t border-border px-4 py-3">
        <Skeleton className="mx-auto h-11 max-w-3xl rounded-2xl" />
      </div>
    </div>
  );
}
