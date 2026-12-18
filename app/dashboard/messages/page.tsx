"use client";
import "@/components/messaging.css";
import { Fragment, Suspense, useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import {
  useQuery,
  useMutation,
  usePaginatedQuery,
  useConvexAuth,
} from "convex/react";
import { Menu } from "@base-ui/react/menu";
import { Tabs } from "@base-ui/react/tabs";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChatCircle,
  DotsThree,
  House,
  PaperPlaneRight,
} from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatDate } from "@/lib/utils";
import { errorMessage } from "@/lib/errors";
import { useConversationPresence } from "@/lib/realtime";
import {
  ActionLink,
  Button,
  Empty,
} from "@/components/ui-system/primitives";
import { NumberPop } from "@/components/public-experience/motion";
import { MessageSearch } from "@/components/message-search";
import { ConversationDetails } from "@/components/conversation-details";
import { MessageComposerTools } from "@/components/message-composer-tools";
import { PresenceDot, TypingIndicator } from "@/components/typing-indicator";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import {
  Avatar,
  BlockedUsers,
  ConversationItem,
  MessageBubble,
  PendingBubble,
  ThreadEventRow,
  type ThreadEvent,
} from "./thread-parts";

type Folder = "all" | "unread" | "archived" | "blocked";
const FOLDERS: { value: Folder; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "archived", label: "Archived" },
  { value: "blocked", label: "Blocked" },
];

export default function MessagesPage() {
  const { authUserId: userId } = useAuthState();
  // useSearchParams needs a Suspense boundary so the route can prerender.
  return (
    <Suspense fallback={<Empty title="Loading messages…" />}>
      <AccountMessages key={userId ?? "signed-out"} />
    </Suspense>
  );
}
function AccountMessages() {
  const searchParams = useSearchParams(),
    { isAuthenticated } = useConvexAuth();
  const convexUser = useCurrentAccount();
  const [selectedId, setSelectedId] = useState<string | null>(
    searchParams.get("conv"),
  );
  const [searching, setSearching] = useState(false),
    [focusMessage, setFocusMessage] = useState<Id<"messages"> | null>(null);
  const [folder, setFolder] = useState<Folder>("all"),
    [mobileThread, setMobileThread] = useState(!!searchParams.get("conv"));
  const {
    results: conversations,
    status: inboxStatus,
    loadMore: loadConversations,
  } = usePaginatedQuery(
    api.inbox.list,
    convexUser && isAuthenticated ? { folder } : "skip",
    { initialNumItems: 20 },
  );
  const inboxSummary = useQuery(
    api.inbox.summary,
    convexUser && isAuthenticated ? {} : "skip",
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<{
    conversationId: string;
    content: string;
    requestId: string;
  } | null>(null);
  const [failedSends, setFailedSends] = useState<
    Record<
      string,
      { conversationId: string; content: string; requestId: string }
    >
  >({});
  const failedSend = selectedId ? failedSends[selectedId] : undefined;
  const [busy, setBusy] = useState(false),
    [focused, setFocused] = useState(false),
    [desktop, setDesktop] = useState(false);
  const selected = useQuery(
    api.inbox.conversation,
    isAuthenticated && convexUser && selectedId ? { id: selectedId } : "skip",
  );
  const {
    results: liveNewest,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.messages.listMessages,
    selected && isAuthenticated && !focusMessage
      ? { conversationId: selected._id }
      : "skip",
    { initialNumItems: 50 },
  );
  const matchWindow = useQuery(
    api.messageSearch.window,
    selected && isAuthenticated && focusMessage
      ? { conversationId: selected._id, messageId: focusMessage }
      : "skip",
  );
  const events = useQuery(
    api.messages.threadEvents,
    selected && isAuthenticated ? { conversationId: selected._id } : "skip",
  );
  const { presence, setTyping } = useConversationPresence(
    selected && !selected.cannotMessage ? selected._id : undefined,
  );
  const newestFirst = focusMessage ? (matchWindow?.messages ?? []) : liveNewest;
  const messages = [...newestFirst].reverse(),
    latestId = newestFirst[0]?._id;
  const send = useMutation(api.messages.sendMessage),
    markRead = useMutation(api.messages.markRead),
    setUnread = useMutation(api.messages.setUnread),
    archive = useMutation(api.messages.setArchived),
    block = useMutation(api.messages.setBlocked);
  const matchRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null),
    textareaRef = useRef<HTMLTextAreaElement>(null),
    sendingLock = useRef(false);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const draft = selectedId ? (drafts[selectedId] ?? "") : "";
  function updateDraft(value: string) {
    if (selectedId) setDrafts((prev) => ({ ...prev, [selectedId]: value }));
    setTyping(value.trim().length > 0);
  }
  useEffect(() => {
    const conv = searchParams.get("conv");
    if (conv) {
      setSelectedId(conv);
      setFocusMessage(null);
      setMobileThread(true);
    }
  }, [searchParams]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const update = () => {
      setFocused(document.visibilityState === "visible" && document.hasFocus());
      setDesktop(media.matches);
    };
    update();
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    document.addEventListener("visibilitychange", update);
    media.addEventListener("change", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      document.removeEventListener("visibilitychange", update);
      media.removeEventListener("change", update);
    };
  }, []);
  useEffect(() => {
    if (
      latestId &&
      focused &&
      !busy &&
      (desktop || mobileThread) &&
      selected &&
      convexUser
    )
      markRead({
        conversationId:
          [selected.tenantId, selected.landlordId].sort().join("_") +
          "_" +
          selected.listingId,
        userId: convexUser._id,
        throughMessageId: latestId,
      }).catch(() => toast.error("Unable to update read status."));
  }, [
    latestId,
    selected?._id,
    focused,
    desktop,
    mobileThread,
    convexUser?._id,
    markRead,
    busy,
  ]);
  useEffect(() => {
    if (focusMessage) matchRef.current?.scrollIntoView({ block: "center" });
    else endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [latestId, sending, focusMessage, presence.otherTyping]);
  function openConversation(id: string, messageId?: Id<"messages"> | null) {
    setSelectedId(id);
    setFocusMessage(messageId ?? null);
    setMobileThread(true);
  }
  async function perform(
    action: () => Promise<unknown>,
    success: string,
    clear = false,
  ) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      if (clear) {
        setSelectedId(null);
        setMobileThread(false);
      }
    } catch (err) {
      toast.error(errorMessage(err, "Unable to update conversation."));
    } finally {
      setBusy(false);
    }
  }
  async function handleSend() {
    if (
      !selected ||
      !convexUser ||
      !draft.trim() ||
      draft.trim().length > 2000 ||
      sendingLock.current ||
      selected.cannotMessage
    )
      return;
    const conversation = selected,
      content = draft.trim(),
      rawDraft = draft;
    const requestId =
      failedSend?.conversationId === selected._id &&
      failedSend.content === content
        ? failedSend.requestId
        : crypto.randomUUID();
    const attempt = { conversationId: selected._id, content, requestId };
    sendingLock.current = true;
    setSending(attempt);
    setTyping(false);
    setFailedSends((prev) => {
      const next = { ...prev };
      delete next[conversation._id];
      return next;
    });
    try {
      await send({
        senderId: convexUser._id,
        receiverId:
          selected.tenantId === convexUser._id
            ? selected.landlordId
            : selected.tenantId,
        listingId: selected.listingId,
        content,
        clientRequestId: requestId,
        origin: "inbox",
      });
      setDrafts((prev) =>
        prev[conversation._id] === rawDraft
          ? { ...prev, [conversation._id]: "" }
          : prev,
      );
      if (selectedRef.current === conversation._id) {
        setFocusMessage(null);
        textareaRef.current?.focus();
      }
    } catch (err) {
      setFailedSends((prev) => ({ ...prev, [conversation._id]: attempt }));
      toast.error(
        errorMessage(err, "Unable to send. Your draft is saved on this page."),
      );
    } finally {
      setSending(null);
      sendingLock.current = false;
    }
  }
  if (isAuthenticated && convexUser === null)
    return (
      <div className="ds-inbox" data-view="list">
        <Empty
          title="Finish setting up your account"
          action={
            <ActionLink variant="primary" href="/onboarding">
              Set up your account
            </ActionLink>
          }
        >
          Complete your profile to use messaging.
        </Empty>
      </div>
    );

  // Booking events join the thread only inside the time span of the loaded
  // messages, so paging older history never shows an event out of place.
  const historyComplete = !focusMessage && status === "Exhausted";
  const from = historyComplete ? -Infinity : (messages[0]?.createdAt ?? Infinity);
  const to = focusMessage
    ? (messages[messages.length - 1]?.createdAt ?? -Infinity)
    : Infinity;
  const timeline: (
    | { kind: "message"; at: number; message: (typeof messages)[number] }
    | { kind: "event"; at: number; event: ThreadEvent }
  )[] = [
    ...messages.map((message) => ({
      kind: "message" as const,
      at: message.createdAt,
      message,
    })),
    ...(events ?? [])
      .filter((event) => event.createdAt >= from && event.createdAt <= to)
      .map((event) => ({ kind: "event" as const, at: event.createdAt, event })),
  ].sort((a, b) => a.at - b.at);
  const otherName = selected?.otherUser?.name ?? "Deleted account";
  const counts: Partial<Record<Folder, number>> = inboxSummary?.ready
    ? { unread: inboxSummary.unread, blocked: inboxSummary.blocked }
    : {};
  const threadLoading = focusMessage
    ? matchWindow === undefined
    : status === "LoadingFirstPage";

  return (
    <div className="ds-inbox" data-view={mobileThread ? "thread" : "list"}>
      <aside className="ds-inbox-list" aria-label="Conversations">
        <header className="ds-inbox-head">
          <h1>Messages</h1>
          <Tabs.Root
            className="ds-tabs"
            value={folder}
            onValueChange={(value) => {
              setFolder(value as Folder);
              setFocusMessage(null);
              setSelectedId(null);
              setMobileThread(false);
            }}
          >
            <Tabs.List aria-label="Message folders" data-motion-tabs>
              <Tabs.Indicator className="ds-tab-indicator" />
              {FOLDERS.map((f) => (
                <Tabs.Tab key={f.value} value={f.value} className="ds-tab">
                  {f.label}
                  {!!counts[f.value] && (
                    <small>
                      <NumberPop value={counts[f.value]!} />
                    </small>
                  )}
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.Root>
        </header>
        <div className="ds-inbox-scroll">
          {convexUser && isAuthenticated && (
            <MessageSearch
              key={convexUser._id}
              folder={folder}
              onActiveChange={(active) => {
                setSearching(active);
                if (!active) setFocusMessage(null);
              }}
              onSelect={(id, messageId) => openConversation(id, messageId)}
            />
          )}
          {!searching && (
            <>
              {folder === "blocked" && isAuthenticated && convexUser && (
                <BlockedUsers />
              )}
              {inboxSummary && !inboxSummary.ready && (
                <p role="status" className="ds-inbox-note">
                  Updating inbox history and folder counts…
                </p>
              )}
              {inboxStatus === "LoadingFirstPage" ? (
                <p role="status" className="ds-inbox-note">
                  Loading conversations…
                </p>
              ) : !conversations.length ? (
                folder !== "blocked" && (
                  <Empty
                    title={
                      folder === "all"
                        ? "No conversations yet"
                        : `No ${folder} conversations`
                    }
                  >
                    {inboxStatus === "CanLoadMore" || !inboxSummary?.ready
                      ? "No conversations shown yet. Older conversations may still be on the way."
                      : folder === "all"
                        ? "Messages with travelers and property owners appear here."
                        : "Conversations you move to this folder appear here."}
                  </Empty>
                )
              ) : (
                conversations.map((conv) => (
                  <ConversationItem
                    key={conv._id}
                    conv={conv}
                    selected={selectedId === conv._id}
                    userId={convexUser!._id}
                    onClick={() => openConversation(conv._id)}
                  />
                ))
              )}
              {inboxStatus === "CanLoadMore" && (
                <div className="ds-inbox-more">
                  <Button
                    variant="secondary"
                    onClick={() => loadConversations(20)}
                  >
                    More conversations
                  </Button>
                </div>
              )}
              {inboxStatus === "LoadingMore" && (
                <p role="status" className="ds-inbox-note">
                  Loading more conversations…
                </p>
              )}
            </>
          )}
        </div>
      </aside>
      <section className="ds-thread" aria-label="Conversation">
        {!selected ? (
          <div className="ds-empty ds-inbox-empty" style={{ flex: 1 }}>
            <ChatCircle size={40} aria-hidden="true" />
            <h3>
              {selectedId
                ? selected === undefined
                  ? "Loading conversation…"
                  : "Conversation unavailable"
                : "Select a conversation"}
            </h3>
            <p>Choose a conversation to read and reply.</p>
          </div>
        ) : (
          <>
            <header className="ds-thread-head">
              <Button
                variant="ghost"
                size="icon"
                className="ds-thread-back"
                aria-label="Back to conversations"
                onClick={() => setMobileThread(false)}
              >
                <ArrowLeft size={16} />
              </Button>
              <Avatar
                name={selected.otherUser?.name}
                src={selected.otherUser?.avatar}
              />
              <div>
                <h2>
                  <span>{otherName}</span>
                  <PresenceDot presence={presence} />
                </h2>
                <p>
                  <House size={12} aria-hidden="true" />
                  <span>{selected.listing?.title ?? "Unavailable property"}</span>
                </p>
              </div>
              <ConversationActions
                busy={busy}
                archived={selected.archived}
                blockedByMe={selected.blockedByMe}
                onUnread={() =>
                  perform(
                    () => setUnread({ conversationId: selected._id }),
                    "Marked unread",
                    true,
                  )
                }
                onArchive={() =>
                  perform(
                    () =>
                      archive({
                        conversationId: selected._id,
                        archived: !selected.archived,
                      }),
                    selected.archived
                      ? "Conversation restored"
                      : "Conversation archived",
                    true,
                  )
                }
                onBlock={() => {
                  if (
                    window.confirm(
                      selected.blockedByMe
                        ? "Unblock this person? Any block they set still applies."
                        : "Block this person? Messaging in both directions stops across all properties.",
                    )
                  )
                    void perform(
                      () =>
                        block({
                          conversationId: selected._id,
                          blocked: !selected.blockedByMe,
                        }),
                      selected.blockedByMe ? "Unblocked" : "Blocked",
                      true,
                    );
                }}
              />
            </header>
            <div className="ds-thread-context">
              <ConversationDetails
                key={selected._id}
                conversationId={selected._id}
                listingId={selected.listingId}
              />
            </div>
            <div className="ds-thread-body" aria-live="polite">
              {threadLoading ? (
                <p className="ds-thread-status" role="status">
                  Loading messages…
                </p>
              ) : (
                <>
                  {focusMessage && (
                    <div className="ds-thread-notice">
                      <span>
                        {matchWindow
                          ? "Showing the search match and nearby messages."
                          : "This saved message is unavailable."}
                      </span>
                      <Button
                        variant="secondary"
                        onClick={() => setFocusMessage(null)}
                      >
                        View latest messages
                      </Button>
                    </div>
                  )}
                  {!focusMessage && status === "CanLoadMore" && (
                    <Button
                      variant="secondary"
                      className="ds-thread-older"
                      onClick={() => loadMore(50)}
                    >
                      Load older messages
                    </Button>
                  )}
                  {!focusMessage && status === "LoadingMore" && (
                    <p className="ds-thread-status" role="status">
                      Loading older messages…
                    </p>
                  )}
                  {timeline.map((item, i) => (
                    <Fragment
                      key={
                        item.kind === "message" ? item.message._id : item.event._id
                      }
                    >
                      {(i === 0 ||
                        new Date(item.at).toDateString() !==
                          new Date(timeline[i - 1].at).toDateString()) && (
                        <p className="ds-thread-day">{formatDate(item.at)}</p>
                      )}
                      {item.kind === "message" ? (
                        <div
                          ref={
                            item.message._id === focusMessage
                              ? matchRef
                              : undefined
                          }
                        >
                          <MessageBubble
                            message={item.message}
                            mine={item.message.senderId === convexUser?._id}
                            focused={item.message._id === focusMessage}
                          />
                        </div>
                      ) : (
                        <ThreadEventRow event={item.event} otherName={otherName} />
                      )}
                    </Fragment>
                  ))}
                  {sending?.conversationId === selected._id &&
                    !newestFirst.some(
                      (m) => m.clientRequestId === sending.requestId,
                    ) && <PendingBubble content={sending.content} />}
                  {!focusMessage && (
                    <TypingIndicator presence={presence} name={otherName} />
                  )}
                  <div ref={endRef} />
                </>
              )}
            </div>
            <div className="ds-composer">
              {selected.cannotMessage ? (
                <p className="ds-composer-closed">
                  {selected.contactRestricted
                    ? "Contact is disabled while an account review is in progress. Existing messages remain available."
                    : selected.blockedByMe
                      ? "You blocked this person. Unblock them to resume messaging."
                      : "Messaging is currently unavailable between these accounts."}
                </p>
              ) : !selected.listing || !selected.otherUser ? (
                <p className="ds-composer-closed">
                  This conversation is read-only because its property or account
                  is unavailable.
                </p>
              ) : (
                <>
                  <MessageComposerTools
                    draft={draft}
                    setDraft={updateDraft}
                    disabled={!!sending}
                  />
                  {failedSend?.conversationId === selected._id && (
                    <p role="alert" className="ds-composer-alert">
                      Send failed. Your draft is still here; press Send to
                      retry.
                    </p>
                  )}
                  <div className="ds-composer-box">
                    <label htmlFor="message-draft" className="sr-only">
                      Message
                    </label>
                    <textarea
                      id="message-draft"
                      ref={textareaRef}
                      value={draft}
                      onChange={(e) => updateDraft(e.target.value)}
                      onBlur={() => setTyping(false)}
                      maxLength={2000}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.shiftKey &&
                          !e.nativeEvent.isComposing
                        ) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      rows={2}
                      placeholder={`Message ${otherName}…`}
                    />
                    <Button
                      variant="primary"
                      size="icon"
                      aria-label="Send message"
                      disabled={!draft.trim() || !!sending}
                      onClick={() => void handleSend()}
                    >
                      <PaperPlaneRight size={15} weight="fill" />
                    </Button>
                  </div>
                  <p className="ds-composer-hint">
                    <span>{draft.length.toLocaleString("en-US")}/2,000</span>
                    <span>Enter to send · Shift+Enter for a new line</span>
                  </p>
                </>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function ConversationActions({
  busy,
  archived,
  blockedByMe,
  onUnread,
  onArchive,
  onBlock,
}: {
  busy: boolean;
  archived: boolean;
  blockedByMe: boolean;
  onUnread: () => void;
  onArchive: () => void;
  onBlock: () => void;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        className="ds-button ds-button--ghost ds-button--icon"
        aria-label="Conversation actions"
        disabled={busy}
      >
        <DotsThree size={18} weight="bold" />
      </Menu.Trigger>
      <Menu.Portal>
        <div className="furnish-ui ds-portal">
          <Menu.Positioner side="bottom" align="end" sideOffset={6}>
            <Menu.Popup className="ds-menu">
              <Menu.Item className="ds-menu-item" onClick={onUnread}>
                Mark unread
              </Menu.Item>
              <Menu.Item className="ds-menu-item" onClick={onArchive}>
                {archived ? "Move to inbox" : "Archive"}
              </Menu.Item>
              <Menu.Item
                className="ds-menu-item ds-menu-item--danger"
                onClick={onBlock}
              >
                {blockedByMe ? "Unblock" : "Block"}
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </div>
      </Menu.Portal>
    </Menu.Root>
  );
}
