"use client";

import Link from "next/link";
import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Bell } from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  badgeLabel,
  bellLabel,
} from "@/components/dashboard/notification-format";
import { NotificationRow, useNow } from "@/components/dashboard/notification-row";
import {
  NOTIFICATIONS_HREF,
  SETTINGS_HREF,
} from "@/components/dashboard/navigation";
import "@/components/dashboard/shell.css";

/** Rows shown in the popover; the page lists the rest. */
const PREVIEW = 6;
/** `markAllRead` works in batches; stop after this many calls per click. */
const MAX_BATCHES = 10;

/** Marks every unread notification read, batch by batch. */
export function useMarkAllRead() {
  const markAllRead = useMutation(api.notifications.markAllRead);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      for (let i = 0; i < MAX_BATCHES; i++) {
        const result = await markAllRead({});
        if (!result.more) break;
      }
    } catch (error) {
      toast.error(errorMessage(error, "Could not mark notifications as read."));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** Marks one notification read without blocking the navigation it started. */
export function useMarkRead() {
  const markRead = useMutation(api.notifications.markRead);
  return (row: Doc<"notifications">) => {
    if (row.read) return;
    markRead({ id: row._id }).catch(() => {
      // The row may have been removed meanwhile; nothing for the person to do.
    });
  };
}

/**
 * The notification bell with its unread badge and a popover of recent
 * notifications. `public` renders in the site header (`w-*` look), `dashboard`
 * in the dashboard bar (`ds-*` look). It renders nothing until Convex has
 * authenticated the visitor, and the badge only ever shows the real count.
 */
export function NotificationBell({
  variant = "dashboard",
}: {
  variant?: "dashboard" | "public";
}) {
  const { isAuthenticated } = useConvexAuth();
  const [open, setOpen] = useState(false);
  const count = useQuery(
    api.notifications.unreadCount,
    isAuthenticated ? {} : "skip",
  );
  if (!isAuthenticated) return null;
  const label = badgeLabel(count ?? 0);
  const isPublic = variant === "public";
  const popup = (
    <Popover.Positioner
      side="bottom"
      align="end"
      sideOffset={isPublic ? 12 : 8}
      className={isPublic ? "w-menu-positioner" : "ds-positioner"}
    >
      <Popover.Popup
        className={cn(
          "notification-popup",
          isPublic ? "furnish-ui w-account-menu" : "ds-popup",
        )}
        data-variant={variant}
      >
        {open && (
          <NotificationPreview
            unread={count ?? 0}
            onNavigate={() => setOpen(false)}
          />
        )}
      </Popover.Popup>
    </Popover.Positioner>
  );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={cn(
          "notification-trigger",
          isPublic
            ? "w-icon-button w-menu-trigger"
            : "ds-button ds-button--ghost ds-button--icon",
        )}
        data-variant={variant}
        aria-label={bellLabel(count)}
      >
        <Bell size={isPublic ? 21 : 18} weight={isPublic ? "regular" : "fill"} />
        {label && (
          <span
            key={label}
            className="notification-badge t-notification-badge"
            aria-hidden="true"
          >
            {label}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        {isPublic ? (
          popup
        ) : (
          <div className="furnish-ui ds-portal">{popup}</div>
        )}
      </Popover.Portal>
    </Popover.Root>
  );
}

function NotificationPreview({
  unread,
  onNavigate,
}: {
  unread: number;
  onNavigate: () => void;
}) {
  const now = useNow();
  const recent = useQuery(api.notifications.list, {
    paginationOpts: { numItems: PREVIEW, cursor: null },
  });
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  return (
    <>
      <div className="notification-popup-head">
        <Popover.Title className="notification-popup-title">
          Notifications
        </Popover.Title>
        {unread > 0 && (
          <button
            type="button"
            className="notification-text-button"
            disabled={markAll.busy}
            onClick={() => void markAll.run()}
          >
            {markAll.busy ? "Marking…" : "Mark all read"}
          </button>
        )}
      </div>
      {recent === undefined ? (
        <p className="notification-popup-state" role="status">
          Loading notifications…
        </p>
      ) : recent.page.length === 0 ? (
        <div className="notification-popup-state">
          <strong>No notifications yet</strong>
          <span>
            Updates about your messages, stays and listings appear here.
          </span>
        </div>
      ) : (
        <ul className="notification-list" aria-label="Recent notifications">
          {recent.page.map((row) => (
            <NotificationRow
              key={row._id}
              row={row}
              now={now}
              onOpen={(r) => {
                markRead(r);
                onNavigate();
              }}
            />
          ))}
        </ul>
      )}
      <div className="notification-popup-foot">
        <Link href={NOTIFICATIONS_HREF} onClick={onNavigate}>
          View all notifications
        </Link>
        <Link href={SETTINGS_HREF} onClick={onNavigate}>
          Settings
        </Link>
      </div>
    </>
  );
}
