"use client";

import { useState } from "react";
import { useMutation, usePaginatedQuery } from "convex/react";
import { Check, Inbox, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { errorMessage } from "@/lib/errors";
import { AdminPageHeader } from "../page-header";
import { DataTable, type Column } from "../data-table";
import { EmptyState } from "../empty-state";
import { FilterTabs } from "../filter-tabs";
import { InboundMessage } from "../inbound-message";
import { INBOUND_KIND_LABEL, type InboundKind } from "../labels";
import { formatRelative, formatShortDate } from "../format";

type Row = FunctionReturnType<typeof api.admin.listInbound>["page"][number];
const KINDS: InboundKind[] = ["contact", "affiliate", "press", "newsletter"];

export function InboundConsole() {
  const [kind, setKind] = useState<InboundKind>("contact");
  const [state, setState] = useState<"new" | "handled">("new");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const { results, status, loadMore } = usePaginatedQuery(api.admin.listInbound, { kind, status: state }, { initialNumItems: 25 });
  const markHandled = useMutation(api.admin.markInboundHandled);
  const open = results.find((r) => r._id === openId) ?? null;

  const handle = async (row: Row) => {
    setBusy((s) => new Set(s).add(row._id));
    try {
      await markHandled({ id: row._id as Id<"inbound"> });
      toast.success("Marked handled");
      if (openId === row._id) setOpenId(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(row._id);
        return n;
      });
    }
  };

  const columns: Column<Row>[] = [
    {
      key: "from",
      header: "From",
      skeleton: "w-40",
      cell: (r) => (
        <button
          type="button"
          onClick={() => setOpenId(r._id)}
          className="block max-w-[14rem] rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block truncate font-medium text-foreground">{r.name || r.email}</span>
          {r.name ? <span className="block truncate text-xs text-muted-foreground">{r.email}</span> : null}
        </button>
      ),
    },
    {
      key: "message",
      header: "Message",
      hideBelow: "md",
      skeleton: "w-64",
      cell: (r) => (
        <span className="block max-w-[28rem]">
          {r.subject ? <span className="block truncate text-sm font-medium text-foreground">{r.subject}</span> : null}
          <span className="block truncate text-sm text-muted-foreground">{r.message || (kind === "newsletter" ? "Newsletter sign-up" : "No message")}</span>
        </span>
      ),
    },
    {
      key: "received",
      header: "Received",
      hideBelow: "sm",
      cell: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground" title={formatShortDate(r.createdAt)}>
          {formatRelative(r.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      skeleton: "w-20",
      cell: (r) =>
        r.status === "new" ? (
          <Button
            variant="outline"
            size="sm"
            className="press max-sm:h-11"
            disabled={busy.has(r._id)}
            onClick={() => void handle(r)}
            aria-label={`Mark message from ${r.email} handled`}
          >
            {busy.has(r._id) ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4 sm:mr-1.5" aria-hidden />}
            <span className="max-sm:sr-only">Handled</span>
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">Handled</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Inbound" description="Contact, affiliate, press and newsletter submissions. Reply by email, then mark handled." />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          id="inbound"
          label="Submission type"
          tabs={KINDS.map((k) => ({ value: k, label: INBOUND_KIND_LABEL[k] }))}
          value={kind}
          onChange={(v) => {
            setKind(v);
            setOpenId(null);
          }}
        />
        <FilterTabs
          id="inbound-state"
          label="Status"
          tabs={[
            { value: "new" as const, label: "New" },
            { value: "handled" as const, label: "Handled" },
          ]}
          value={state}
          onChange={(v) => {
            setState(v);
            setOpenId(null);
          }}
        />
      </div>
      <DataTable
        caption={`${INBOUND_KIND_LABEL[kind]} submissions, ${state}`}
        panelId="inbound-panel"
        columns={columns}
        rows={status === "LoadingFirstPage" ? undefined : results}
        getRowId={(r) => r._id}
        status={status}
        onLoadMore={() => loadMore(25)}
        onRowClick={(r) => setOpenId(r._id)}
        activeRowId={openId}
        empty={
          <EmptyState
            icon={Inbox}
            title={state === "new" ? `No new ${INBOUND_KIND_LABEL[kind].toLowerCase()} messages` : "Nothing handled yet"}
            body={state === "new" ? "You are caught up here." : "Handled submissions are kept for reference."}
          />
        }
      />
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          {open ? (
            <>
              <SheetHeader className="border-b border-border px-5 py-4 text-left">
                <SheetTitle className="pr-8">{INBOUND_KIND_LABEL[open.kind]} message</SheetTitle>
                <SheetDescription>From {open.email}</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                <InboundMessage item={open} busy={busy.has(open._id)} onMarkHandled={() => void handle(open)} />
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
