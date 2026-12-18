"use client";

import Link from "next/link";
import { ScrollText } from "lucide-react";
import { DataTable, type Column, type PageStatus } from "./data-table";
import { EmptyState } from "./empty-state";
import { auditActionLabel, auditTargetHref, formatDateTime, formatRelative } from "./format";

export interface AuditRow {
  _id: string;
  action: string;
  targetTable: string;
  targetId: string;
  detail?: string;
  createdAt: number;
  actor: { _id: string; name: string; email: string } | null;
}

const columns: Column<AuditRow>[] = [
  {
    key: "time",
    header: "When",
    skeleton: "w-20",
    cell: (a) => (
      <time dateTime={new Date(a.createdAt).toISOString()} title={formatDateTime(a.createdAt)} className="whitespace-nowrap text-sm text-muted-foreground">
        {formatRelative(a.createdAt)}
      </time>
    ),
  },
  {
    key: "actor",
    header: "Actor",
    hideBelow: "md",
    cell: (a) =>
      a.actor ? (
        <span className="block max-w-[12rem]">
          <span className="block truncate text-sm text-foreground">{a.actor.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{a.actor.email}</span>
        </span>
      ) : (
        <span className="text-sm text-muted-foreground">System</span>
      ),
  },
  {
    key: "action",
    header: "Action",
    skeleton: "w-32",
    cell: (a) => (
      <span className="block">
        <span className="block text-sm font-medium text-foreground">{auditActionLabel(a.action)}</span>
        <code className="break-all text-[11px] text-muted-foreground">{a.action}</code>
      </span>
    ),
  },
  {
    key: "target",
    header: "Target",
    hideBelow: "sm",
    cell: (a) => {
      const href = auditTargetHref(a.targetTable, a.targetId);
      const label = (
        <>
          <span className="text-muted-foreground">{a.targetTable}/</span>
          {a.targetId.slice(0, 8)}…
        </>
      );
      return href ? (
        <Link href={href} className="font-mono text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" title={a.targetId}>
          {label}
        </Link>
      ) : (
        <span className="font-mono text-xs text-foreground" title={a.targetId}>
          {label}
        </span>
      );
    },
  },
  {
    key: "detail",
    header: "Detail",
    hideBelow: "lg",
    skeleton: "w-48",
    cell: (a) => <span className="line-clamp-2 max-w-[24rem] break-words text-sm text-muted-foreground">{a.detail || "–"}</span>,
  },
];

export function AuditTable({ rows, status, onLoadMore }: { rows: AuditRow[] | undefined; status: PageStatus; onLoadMore?: () => void }) {
  return (
    <DataTable
      caption="Audit log"
      columns={columns}
      rows={rows}
      getRowId={(a) => a._id}
      status={status}
      onLoadMore={onLoadMore}
      skeletonRows={10}
      empty={<EmptyState icon={ScrollText} title="No admin actions yet" body="Approvals, role changes, suspensions and invites are recorded here." />}
    />
  );
}
