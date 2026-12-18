"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  Buildings,
  CalendarBlank,
  ChatCircle,
  FileText,
  Lifebuoy,
  Star,
} from "@phosphor-icons/react";
import type { Doc } from "@/convex/_generated/dataModel";
import {
  notificationTone,
  relativeTime,
  type NotificationTone,
} from "@/components/dashboard/notification-format";

const icons: Record<NotificationTone, typeof Bell> = {
  message: ChatCircle,
  stay: CalendarBlank,
  listing: Buildings,
  review: Star,
  support: Lifebuoy,
  request: FileText,
  general: Bell,
};

/**
 * One notification. Used by the bell popover and the notifications page, which
 * share the `notification-*` styles in `shell.css`. Opening a row with
 * a link marks it read; `action` holds an optional trailing control.
 */
export function NotificationRow({
  row,
  now,
  onOpen,
  action,
}: {
  row: Doc<"notifications">;
  now: number;
  onOpen?: (row: Doc<"notifications">) => void;
  action?: ReactNode;
}) {
  const Icon = icons[notificationTone(row.kind)];
  const content = (
    <>
      <span className="notification-icon" aria-hidden="true">
        <Icon size={15} weight="fill" />
      </span>
      <span className="notification-copy">
        <strong>{row.title}</strong>
        {row.body && <span className="notification-body">{row.body}</span>}
        <time dateTime={new Date(row.createdAt).toISOString()}>
          {relativeTime(row.createdAt, now)}
        </time>
      </span>
      {!row.read && (
        <span className="notification-dot">
          <span className="sr-only">Unread</span>
        </span>
      )}
    </>
  );
  return (
    <li className="notification-row" data-unread={!row.read}>
      {row.href ? (
        <Link
          href={row.href}
          className="notification-main"
          onClick={() => onOpen?.(row)}
        >
          {content}
        </Link>
      ) : (
        <div className="notification-main">{content}</div>
      )}
      {action}
    </li>
  );
}

/** The current time for relative labels, refreshed every minute while mounted. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
