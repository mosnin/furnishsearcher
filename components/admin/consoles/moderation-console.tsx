"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { Check, ClipboardCheck, ExternalLink, Eye, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { AdminPageHeader } from "../page-header";
import { DataTable, type Column } from "../data-table";
import { EmptyState } from "../empty-state";
import { FilterTabs } from "../filter-tabs";
import { ListingPreview } from "../listing-preview";
import { Thumb } from "../media";
import { ReasonDialog } from "../reason-dialog";
import { ListingStatusBadge, type ListingStatus } from "../status-badge";
import { formatCount, formatMoney, formatRelative, formatShortDate, sumCounts } from "../format";

type Row = FunctionReturnType<typeof api.listings.adminList>["page"][number];
type Tab = ListingStatus | "all";
const TABS: { value: Tab; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export const REJECT_PRESETS = [
  "Photos are missing, low quality or not of this home",
  "Description is incomplete or inaccurate",
  "Price or stay terms look wrong",
  "Address could not be verified",
  "Possible duplicate listing",
  "Violates our content or fair housing policy",
];

const EMPTY: Record<Tab, { title: string; body: string }> = {
  pending: { title: "Nothing to review", body: "New and edited listings appear here until approved." },
  active: { title: "No active listings", body: "Approved listings that hosts have published show here." },
  inactive: { title: "No inactive listings", body: "Listings paused by hosts or deactivated by admins show here." },
  rejected: { title: "No rejected listings", body: "Listings you send back for changes show here." },
  all: { title: "No listings yet", body: "Listings appear here as soon as hosts create them." },
};

function isTyping(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}

export function ModerationConsole() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("status");
  const tab: Tab = TABS.some((t) => t.value === raw) ? (raw as Tab) : "pending";
  const reviewParam = params.get("review");

  const overview = useQuery(api.admin.overview);
  const { results, status, loadMore } = usePaginatedQuery(
    api.listings.adminList,
    tab === "all" ? {} : { status: tab },
    { initialNumItems: 20 }
  );
  const approve = useMutation(api.listings.approveListing);
  const reject = useMutation(api.listings.rejectListing);

  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [previewId, setPreviewId] = useState<string | null>(reviewParam);
  const [rejectTarget, setRejectTarget] = useState<Row | null>(null);
  // Keyboard cursor; null until the moderator uses j/k so no row looks selected by default.
  const [cursor, setCursor] = useState<number | null>(null);

  const rows = status === "LoadingFirstPage" ? undefined : results;
  const preview = useMemo(() => results.find((r) => r._id === previewId) ?? null, [results, previewId]);

  const counts = overview?.listingsByStatus;
  const tabs = TABS.map((t) => ({
    ...t,
    count: counts
      ? t.value === "all"
        ? formatCount(sumCounts([counts.active, counts.pending, counts.inactive, counts.rejected]))
        : formatCount(counts[t.value])
      : undefined,
  }));

  const setTab = (v: Tab) => {
    const sp = new URLSearchParams(params.toString());
    if (v === "pending") sp.delete("status");
    else sp.set("status", v);
    sp.delete("review");
    setCursor(null);
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false });
  };

  const withBusy = useCallback(async (id: string, fn: () => Promise<void>) => {
    setBusy((s) => new Set(s).add(id));
    try {
      await fn();
    } finally {
      setBusy((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
    }
  }, []);

  const doApprove = useCallback(
    (row: Row) =>
      withBusy(row._id, async () => {
        try {
          const res = await approve({ id: row._id as Id<"listings"> });
          toast.success(res.alreadyApproved ? "Already live" : `Approved "${row.title}"`, {
            description: res.alreadyApproved ? undefined : "The host was notified.",
          });
        } catch (e) {
          toast.error(errorMessage(e));
        }
      }),
    [approve, withBusy]
  );

  const doReject = async (reason: string) => {
    const row = rejectTarget;
    if (!row) return;
    await withBusy(row._id, async () => {
      try {
        await reject({ id: row._id as Id<"listings">, reason });
        toast.success(`Sent "${row.title}" back for changes`, { description: "The host received your reason by email." });
      } catch (e) {
        toast.error(errorMessage(e));
        throw e;
      }
    });
  };

  const canApprove = (r: Row) => r.status === "pending" || r.status === "rejected";
  const canReject = (r: Row) => r.status !== "rejected";

  // Keyboard shortcuts: j/k move, o/Enter open, a approve, r reject.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || rejectTarget) return;
      const list = results;
      if (!list.length) return;
      const idx = cursor === null ? 0 : Math.min(cursor, list.length - 1);
      const current = preview ?? (cursor === null ? undefined : list[idx]);
      if (!preview && (e.key === "j" || e.key === "k")) {
        e.preventDefault();
        setCursor(cursor === null ? 0 : Math.max(0, Math.min(list.length - 1, idx + (e.key === "j" ? 1 : -1))));
      } else if (!preview && (e.key === "o" || e.key === "Enter") && !(e.target as HTMLElement)?.closest?.("a,button")) {
        e.preventDefault();
        setPreviewId(list[idx]._id);
      } else if (e.key === "a" && current && canApprove(current) && !busy.has(current._id)) {
        e.preventDefault();
        void doApprove(current);
      } else if (e.key === "r" && current && canReject(current) && !busy.has(current._id)) {
        e.preventDefault();
        setRejectTarget(current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [results, cursor, preview, rejectTarget, busy, doApprove]);

  const closePreview = () => {
    setPreviewId(null);
    if (reviewParam) {
      const sp = new URLSearchParams(params.toString());
      sp.delete("review");
      router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false });
    }
  };

  const renderActions = (row: Row, labelled = false) => {
    const isBusy = busy.has(row._id);
    return (
      <div className={cn("flex items-center gap-1", labelled ? "flex-wrap gap-2" : "justify-end")}>
        {!labelled ? (
          <Button
            variant="ghost"
            size="icon"
            className="press hidden sm:inline-flex sm:h-9 sm:w-9"
            aria-label={`Preview ${row.title}`}
            onClick={() => setPreviewId(row._id)}
          >
            <Eye className="h-4 w-4" aria-hidden />
          </Button>
        ) : null}
        {canApprove(row) ? (
          <Button
            size={labelled ? "default" : "sm"}
            className="press max-sm:h-11"
            disabled={isBusy}
            onClick={() => void doApprove(row)}
            aria-label={labelled ? undefined : `Approve ${row.title}`}
          >
            {isBusy ? <Loader2 className="h-4 w-4 animate-spin sm:mr-1.5" aria-hidden /> : <Check className="h-4 w-4 sm:mr-1.5" aria-hidden />}
            <span className={labelled ? "ml-1.5 sm:ml-0" : "max-sm:sr-only"}>Approve</span>
          </Button>
        ) : null}
        {canReject(row) ? (
          <Button
            variant="outline"
            size={labelled ? "default" : "sm"}
            className="press max-sm:h-11"
            disabled={isBusy}
            onClick={() => setRejectTarget(row)}
            aria-label={labelled ? undefined : `${row.status === "active" ? "Take down" : "Reject"} ${row.title}`}
          >
            <X className="h-4 w-4 sm:mr-1.5" aria-hidden />
            <span className={labelled ? "ml-1.5 sm:ml-0" : "max-sm:sr-only"}>{row.status === "active" ? "Take down" : "Reject"}</span>
          </Button>
        ) : null}
      </div>
    );
  };

  const columns: Column<Row>[] = [
    {
      key: "listing",
      header: "Listing",
      skeleton: "w-48",
      cell: (r) => (
        <button
          type="button"
          onClick={() => setPreviewId(r._id)}
          className="flex min-w-0 max-w-[10rem] items-center gap-3 min-[400px]:max-w-[14rem] sm:max-w-[22rem] rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Thumb src={r.photos[0]} className="h-10 w-12 sm:h-12 sm:w-16" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-foreground">{r.title}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {r.city}, {r.state} · {formatMoney(r.price)}/mo
            </span>
          </span>
        </button>
      ),
    },
    {
      key: "host",
      header: "Host",
      hideBelow: "md",
      cell: (r) =>
        r.landlord ? (
          <span className="block min-w-0 max-w-[14rem]">
            <span className="block truncate text-sm text-foreground">{r.landlord.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{r.landlord.email}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">Unknown</span>
        ),
    },
    {
      key: "created",
      header: "Submitted",
      hideBelow: "lg",
      cell: (r) => (
        <span className="whitespace-nowrap text-sm text-muted-foreground" title={formatShortDate(r.createdAt)}>
          {formatRelative(r.updatedAt ?? r.createdAt)}
        </span>
      ),
    },
    { key: "status", header: "Status", hideBelow: "sm", skeleton: "w-20", cell: (r) => <ListingStatusBadge status={r.status} /> },
    { key: "actions", header: <span className="sr-only">Actions</span>, align: "right", skeleton: "w-32", cell: (r) => renderActions(r) },
  ];

  const activeRow = cursor === null ? null : (rows?.[Math.min(cursor, rows.length - 1)]?._id ?? null);

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Listing moderation"
        description="Approve listings before they go live, or send them back with a reason the host can act on."
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs id="moderation" label="Listing status" tabs={tabs} value={tab} onChange={setTab} />
        <p className="hidden text-xs text-muted-foreground lg:block">
          Shortcuts: <kbd className="rounded border border-border px-1">j</kbd>/<kbd className="rounded border border-border px-1">k</kbd> move ·{" "}
          <kbd className="rounded border border-border px-1">o</kbd> open · <kbd className="rounded border border-border px-1">a</kbd> approve ·{" "}
          <kbd className="rounded border border-border px-1">r</kbd> reject
        </p>
      </div>
      <DataTable
        caption={`Listings: ${tab}`}
        panelId="moderation-panel"
        columns={columns}
        rows={rows}
        getRowId={(r) => r._id}
        status={status}
        onLoadMore={() => loadMore(20)}
        onRowClick={(r) => setPreviewId(r._id)}
        activeRowId={activeRow}
        empty={<EmptyState icon={ClipboardCheck} title={EMPTY[tab].title} body={EMPTY[tab].body} />}
      />

      <Sheet open={!!previewId && !!preview} onOpenChange={(o) => !o && closePreview()}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {preview ? (
            <>
              <SheetHeader className="border-b border-border px-5 py-4 text-left">
                <SheetTitle className="pr-8">Review listing</SheetTitle>
                <SheetDescription>Check photos, copy and terms before deciding.</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                <ListingPreview listing={preview} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-4">
                <Button asChild variant="ghost" className="press max-sm:h-11">
                  <Link href={`/listings/${preview._id}`} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-1.5 h-4 w-4" aria-hidden />
                    Public page<span className="sr-only"> (opens in new tab)</span>
                  </Link>
                </Button>
                {renderActions(preview, true)}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <ReasonDialog
        open={!!rejectTarget}
        onOpenChange={(o) => !o && setRejectTarget(null)}
        title={rejectTarget?.status === "active" ? "Take down listing" : "Reject listing"}
        description={
          rejectTarget ? (
            <>
              &ldquo;{rejectTarget.title}&rdquo; will be hidden from search. The host gets this reason by email and can edit and resubmit.
            </>
          ) : null
        }
        confirmLabel={rejectTarget?.status === "active" ? "Take down" : "Reject listing"}
        destructive
        reasonLabel="Reason for the host"
        placeholder="Explain what needs to change."
        presets={REJECT_PRESETS}
        onConfirm={doReject}
      />
    </div>
  );
}
