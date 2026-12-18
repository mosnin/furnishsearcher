"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { MessageSquare } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";
import { ConversationList, type InboxFilter } from "./conversation-list";
import { ThreadPane } from "./thread-pane";
import { NewConversation } from "./new-conversation";
import { PaneErrorBoundary } from "./error-boundary";

function useIsDesktop() {
  const [desktop, setDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return desktop;
}

/**
 * Two-pane inbox. URL is the state: ?conv=<id> opens a thread, ?listing=<id> opens a composer.
 * Desktop auto-opens the newest thread; mobile shows the list until the user picks one
 * (so nothing is marked read without being seen).
 */
export function Inbox() {
  const router = useRouter();
  const params = useSearchParams();
  const convId = params.get("conv");
  const listingId = params.get("listing");
  const [filter, setFilter] = useState<InboxFilter>("inbox");
  const conversations = useQuery(api.messages.list, { archived: filter === "archived" });
  const desktop = useIsDesktop();

  useEffect(() => {
    if (desktop && !convId && !listingId && filter === "inbox" && conversations && conversations.length > 0) {
      router.replace(`/dashboard/messages?conv=${conversations[0]._id}`, { scroll: false });
    }
  }, [desktop, convId, listingId, filter, conversations, router]);

  const existingForListing = listingId ? conversations?.find((c) => c.listingId === listingId && c.myRole === "guest")?._id ?? null : null;
  const paneOpen = !!convId || !!listingId;
  const back = () => router.push("/dashboard/messages", { scroll: false });

  const notFound = (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-[15px] font-semibold text-foreground">We couldn&apos;t open that conversation</p>
      <Link href="/dashboard/messages" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        Back to messages
      </Link>
    </div>
  );

  return (
    <div className="flex h-full overflow-hidden bg-background">
      <ConversationList
        conversations={conversations}
        selectedId={convId}
        filter={filter}
        onFilterChange={setFilter}
        className={cn("w-full shrink-0 border-r border-border md:flex md:w-80 lg:w-96", paneOpen ? "hidden" : "flex")}
      />
      <section aria-label="Conversation" className={cn("min-w-0 flex-1 flex-col", paneOpen ? "flex" : "hidden md:flex")}>
        {listingId ? (
          <PaneErrorBoundary fallback={notFound} resetKey={listingId}>
            <NewConversation listingId={listingId} existingConversationId={existingForListing} onBack={back} />
          </PaneErrorBoundary>
        ) : convId ? (
          <PaneErrorBoundary fallback={notFound} resetKey={convId}>
            <ThreadPane key={convId} conversationId={convId} onBack={back} />
          </PaneErrorBoundary>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
              <MessageSquare className="h-5 w-5" aria-hidden />
            </span>
            <p className="text-[15px] font-semibold text-foreground">Select a conversation</p>
            <p className="max-w-xs text-sm text-muted-foreground">Pick a thread on the left to read and reply.</p>
          </div>
        )}
      </section>
    </div>
  );
}
