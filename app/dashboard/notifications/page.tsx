"use client";

import { useState } from "react";
import { useConvexAuth, usePaginatedQuery, useQuery } from "convex/react";
import { Checks, GearSix } from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import {
  ActionLink,
  Button,
  Empty,
  PageHeader,
  Panel,
  ViewTabs,
} from "@/components/ui-system/primitives";
import { NumberPop } from "@/components/public-experience/motion";
import {
  NotificationRow,
  useNow,
} from "@/components/dashboard/notification-row";
import { useMarkAllRead, useMarkRead } from "@/components/notification-bell";
import { SETTINGS_HREF } from "@/components/dashboard/navigation";
import "@/components/dashboard/shell.css";

const PAGE = 20;

export default function NotificationsPage() {
  const { isAuthenticated } = useConvexAuth();
  const [view, setView] = useState("all");
  const unread = useQuery(
    api.notifications.unreadCount,
    isAuthenticated ? {} : "skip",
  );
  const markAll = useMarkAllRead();
  return (
    <div className="ds-page">
      <PageHeader
        title="Notifications"
        description="Updates about your messages, stays and listings."
        action={
          <div className="notification-page-actions">
            <ActionLink variant="ghost" href={SETTINGS_HREF}>
              <GearSix size={14} /> Settings
            </ActionLink>
            <Button
              variant="secondary"
              disabled={!unread || markAll.busy}
              onClick={() => void markAll.run()}
            >
              <Checks size={14} />
              {markAll.busy ? "Marking…" : "Mark all read"}
            </Button>
          </div>
        }
      />
      <ViewTabs
        value={view}
        onValueChange={setView}
        tabs={[
          { value: "all", label: "All" },
          {
            value: "unread",
            label: unread ? `Unread (${unread > 99 ? "99+" : unread})` : "Unread",
          },
        ]}
      >
        <NotificationList
          key={view}
          unreadOnly={view === "unread"}
          enabled={isAuthenticated}
        />
      </ViewTabs>
    </div>
  );
}

function NotificationList({
  unreadOnly,
  enabled,
}: {
  unreadOnly: boolean;
  enabled: boolean;
}) {
  const now = useNow();
  const markRead = useMarkRead();
  const { results, status, loadMore } = usePaginatedQuery(
    api.notifications.list,
    enabled ? { unreadOnly } : "skip",
    { initialNumItems: PAGE },
  );
  if (status === "LoadingFirstPage")
    return (
      <Panel>
        <div className="notification-page-loading" role="status">
          <span className="sr-only">Loading notifications…</span>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className="t-skeleton" aria-hidden="true" />
          ))}
        </div>
      </Panel>
    );
  if (results.length === 0)
    return (
      <Panel>
        {unreadOnly ? (
          <Empty title="You are all caught up">
            New updates appear here until you open them.
          </Empty>
        ) : (
          <Empty title="No notifications yet">
            Updates about your messages, stay requests and listings appear
            here.
          </Empty>
        )}
      </Panel>
    );
  return (
    <Panel>
      <ul className="notification-list notification-page-list">
        {results.map((row) => (
          <NotificationRow
            key={row._id}
            row={row}
            now={now}
            onOpen={markRead}
            action={
              !row.read && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Mark "${row.title}" as read`}
                  title="Mark as read"
                  onClick={() => markRead(row)}
                >
                  <Checks size={14} />
                </Button>
              )
            }
          />
        ))}
      </ul>
      <div className="ds-directory-foot">
        <span>
          Showing <NumberPop value={results.length} />{" "}
          {unreadOnly ? "unread " : ""}
          {results.length === 1 ? "notification" : "notifications"}
        </span>
        {status === "CanLoadMore" || status === "LoadingMore" ? (
          <Button
            variant="secondary"
            disabled={status === "LoadingMore"}
            onClick={() => loadMore(PAGE)}
          >
            {status === "LoadingMore" ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}
