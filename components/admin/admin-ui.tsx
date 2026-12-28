"use client";

import type { ComponentProps, ReactNode } from "react";
import { Button, Status } from "@/components/ui-system/primitives";
import { cn } from "@/lib/utils";
import "./admin.css";

/** Multi-line field in the dashboard field geometry. */
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea className={cn("ds-input ds-textarea", className)} {...props} />
  );
}

export const roleLabels: Record<string, string> = {
  tenant: "Traveler",
  landlord: "Property owner",
  admin: "Platform admin",
};

/**
 * The contact form stores its subjects in Title Case (they are the values the
 * server accepts); show them in Getaway's sentence case.
 */
const subjectLabels: Record<string, string> = {
  "General Inquiry": "General inquiry",
  "Report a Listing": "Report a listing",
  "Landlord Support": "Landlord support",
  "Technical Issue": "Technical issue",
  Partnership: "Partnership",
};
export const subjectLabel = (subject: string) => subjectLabels[subject] ?? subject;

export function AccountState({
  offboarded,
  suspendedAt,
}: {
  offboarded: boolean;
  suspendedAt?: number;
}) {
  if (offboarded) return <Status>Deleted</Status>;
  if (suspendedAt !== undefined)
    return <Status tone="critical">Suspended</Status>;
  return <Status tone="positive">Active</Status>;
}

export function formatDateTime(value: number) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

/** Stay dates are whole UTC days. */
export function formatStayDate(value: number) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

type PageStatus =
  | "LoadingFirstPage"
  | "CanLoadMore"
  | "LoadingMore"
  | "Exhausted";

/** Table footer for a paginated console: what is loaded and a load-more button. */
export function DirectoryFoot({
  status,
  loaded,
  noun,
  onMore,
  more = "Load more",
  children,
}: {
  status: PageStatus;
  loaded: number;
  noun: string;
  onMore: () => void;
  more?: string;
  children?: ReactNode;
}) {
  const canMore = status === "CanLoadMore" || status === "LoadingMore";
  return (
    <footer className="ds-directory-foot">
      <span role="status">
        {status === "LoadingFirstPage"
          ? "Loading…"
          : canMore
            ? `${loaded.toLocaleString("en-US")} ${noun} shown. More remain.`
            : loaded === 1
              ? `Showing 1 ${noun}.`
              : `Showing all ${loaded.toLocaleString("en-US")} ${noun}.`}
        {children}
      </span>
      {canMore && (
        <Button
          variant="secondary"
          disabled={status === "LoadingMore"}
          onClick={onMore}
        >
          {status === "LoadingMore" ? "Loading…" : more}
        </Button>
      )}
    </footer>
  );
}

export const caseKinds: Record<string, string> = {
  support: "Support",
  listing_report: "Listing report",
  message_report: "Message report",
};

const caseStates = {
  open: { label: "Open", tone: "caution" },
  reviewing: { label: "In review", tone: "caution" },
  resolved: { label: "Resolved", tone: "positive" },
  dismissed: { label: "Closed", tone: "neutral" },
} as const;

export function CaseState({ status }: { status: keyof typeof caseStates }) {
  const state = caseStates[status];
  return <Status tone={state.tone}>{state.label}</Status>;
}

/** Whole-dollar monthly amounts, e.g. "$2,650". */
export function formatDollars(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}
