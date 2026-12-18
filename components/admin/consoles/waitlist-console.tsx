"use client";

import { useCallback, useEffect, useState } from "react";
import { useConvex, useMutation, usePaginatedQuery } from "convex/react";
import { ChevronDown, Download, ListChecks, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/errors";
import { AdminPageHeader } from "../page-header";
import { DataTable, type Column } from "../data-table";
import { EmptyState } from "../empty-state";
import { FilterTabs } from "../filter-tabs";
import { ReasonDialog } from "../reason-dialog";
import { WaitlistStatusBadge, type WaitlistStatus } from "../status-badge";
import { WAITLIST_ROLE_LABEL } from "../labels";
import { downloadText, formatRelative, formatShortDate, toCsv } from "../format";

type Row = FunctionReturnType<typeof api.admin.listWaitlist>["page"][number];
type Counts = { waiting: number; invited: number; joined: number; truncated: boolean };

const STATUSES: { value: WaitlistStatus; label: string }[] = [
  { value: "waiting", label: "Waiting" },
  { value: "invited", label: "Invited" },
  { value: "joined", label: "Joined" },
];

export function WaitlistConsole() {
  const convex = useConvex();
  const [tab, setTab] = useState<WaitlistStatus>("waiting");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState<Counts | null>(null);
  const [inviting, setInviting] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { results, status, loadMore } = usePaginatedQuery(api.admin.listWaitlist, { status: tab }, { initialNumItems: 50 });
  const invite = useMutation(api.admin.inviteWaitlist);

  // Counts come from one bounded, non-reactive read (same source as the CSV export),
  // refreshed after invites by bumping `countsVersion`.
  const [countsVersion, setCountsVersion] = useState(0);
  const refreshCounts = useCallback(() => setCountsVersion((v) => v + 1), []);
  useEffect(() => {
    let cancelled = false;
    convex
      .query(api.admin.exportWaitlist, {})
      .then((data) => {
        if (cancelled) return;
        const c: Counts = { waiting: 0, invited: 0, joined: 0, truncated: data.truncated };
        for (const r of data.rows) c[r.status as WaitlistStatus] += 1;
        setCounts(c);
      })
      .catch(() => !cancelled && setCounts(null));
    return () => {
      cancelled = true;
    };
  }, [convex, countsVersion]);

  const changeTab = (v: WaitlistStatus) => {
    setTab(v);
    setSelected(new Set());
  };

  const inviteOne = async (row: Row) => {
    setInviting((s) => new Set(s).add(row._id));
    try {
      await invite({ id: row._id as Id<"waitlist"> });
      toast.success(`Invite sent to ${row.email}`);
      refreshCounts();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setInviting((s) => {
        const n = new Set(s);
        n.delete(row._id);
        return n;
      });
    }
  };

  const inviteSelected = async () => {
    const ids = [...selected];
    setInviting(new Set(ids));
    let ok = 0;
    const failed: string[] = [];
    for (const id of ids) {
      try {
        await invite({ id: id as Id<"waitlist"> });
        ok += 1;
      } catch (e) {
        failed.push(errorMessage(e));
      }
    }
    setInviting(new Set());
    setSelected(new Set());
    refreshCounts();
    if (ok) toast.success(`Sent ${ok} invite${ok === 1 ? "" : "s"}`);
    if (failed.length) toast.error(`${failed.length} invite${failed.length === 1 ? "" : "s"} failed`, { description: failed[0] });
  };

  const exportCsv = async (which: WaitlistStatus | "all") => {
    setExporting(true);
    try {
      const data = await convex.query(api.admin.exportWaitlist, which === "all" ? {} : { status: which });
      const csv = toCsv(data.columns, data.rows);
      downloadText(`waitlist-${which}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      toast.success(`Exported ${data.rows.length.toLocaleString("en-US")} row${data.rows.length === 1 ? "" : "s"}`, {
        description: data.truncated ? "Capped at 5,000 rows, newest first." : undefined,
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const fmt = (n: number) => `${n.toLocaleString("en-US")}${counts?.truncated ? "+" : ""}`;
  const tabs = STATUSES.map((s) => ({ ...s, count: counts ? fmt(counts[s.value]) : undefined }));
  const selectable = tab !== "joined";

  const columns: Column<Row>[] = [
    {
      key: "person",
      header: "Person",
      skeleton: "w-48",
      cell: (r) => (
        <span className="block max-w-[18rem]">
          <span className="block truncate font-medium text-foreground">{r.name || r.email}</span>
          {r.name ? <span className="block truncate text-xs text-muted-foreground">{r.email}</span> : null}
        </span>
      ),
    },
    { key: "role", header: "Wants to", hideBelow: "sm", cell: (r) => <span className="text-sm text-foreground">{WAITLIST_ROLE_LABEL[r.role]}</span> },
    { key: "city", header: "City", hideBelow: "md", cell: (r) => <span className="text-sm text-muted-foreground">{r.city || "–"}</span> },
    {
      key: "source",
      header: "Source",
      hideBelow: "lg",
      cell: (r) => (
        <span className="text-sm text-muted-foreground">
          {r.source || "Direct"}
          {r.referredBy ? ` · ref ${r.referredBy}` : ""}
        </span>
      ),
    },
    {
      key: "joined",
      header: tab === "invited" ? "Invited" : "Signed up",
      hideBelow: "md",
      cell: (r) => {
        const at = tab === "invited" && r.invitedAt ? r.invitedAt : r.createdAt;
        return (
          <span className="whitespace-nowrap text-sm text-muted-foreground" title={formatShortDate(at)}>
            {formatRelative(at)}
          </span>
        );
      },
    },
    {
      key: "action",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      skeleton: "w-16",
      cell: (r) =>
        r.status === "joined" ? (
          <WaitlistStatusBadge status="joined" />
        ) : (
          <Button
            size="sm"
            variant={r.status === "invited" ? "outline" : "default"}
            className="press max-sm:h-11"
            disabled={inviting.has(r._id)}
            onClick={() => void inviteOne(r)}
            aria-label={`${r.status === "invited" ? "Resend invite to" : "Invite"} ${r.email}`}
          >
            {inviting.has(r._id) ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : r.status === "invited" ? "Resend" : "Invite"}
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Waitlist"
        description="Invite people in batches. Each invite emails a sign-up link."
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="press max-sm:h-11" disabled={exporting}>
                {exporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Download className="mr-2 h-4 w-4" aria-hidden />}
                Export CSV
                <ChevronDown className="ml-1.5 h-4 w-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void exportCsv(tab)}>
                {STATUSES.find((s) => s.value === tab)?.label} only
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void exportCsv("all")}>All statuses</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs id="waitlist" label="Waitlist status" tabs={tabs} value={tab} onChange={changeTab} />
        {selectable ? (
          <Button className="press max-sm:h-11" disabled={selected.size === 0 || inviting.size > 0} onClick={() => setBulkOpen(true)}>
            <Send className="mr-2 h-4 w-4" aria-hidden />
            {tab === "invited" ? "Resend" : "Invite"} selected{selected.size ? ` (${selected.size})` : ""}
          </Button>
        ) : null}
      </div>
      <DataTable
        caption={`Waitlist: ${tab}`}
        panelId="waitlist-panel"
        columns={columns}
        rows={status === "LoadingFirstPage" ? undefined : results}
        getRowId={(r) => r._id}
        status={status}
        onLoadMore={() => loadMore(50)}
        selection={selectable ? { selected, onChange: setSelected, isSelectable: (r) => r.status !== "joined" } : undefined}
        empty={
          <EmptyState
            icon={ListChecks}
            title={tab === "waiting" ? "Nobody is waiting" : tab === "invited" ? "No open invites" : "No one has joined from the waitlist yet"}
            body={tab === "waiting" ? "Sign-ups from the waitlist page show here." : "Switch status to see other people."}
          />
        }
      />
      <ReasonDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        title={`${tab === "invited" ? "Resend" : "Send"} ${selected.size} invite${selected.size === 1 ? "" : "s"}?`}
        description="Each person gets an email with a link to create their account. This is recorded in the audit log."
        confirmLabel="Send invites"
        reason="none"
        onConfirm={inviteSelected}
      />
    </div>
  );
}
