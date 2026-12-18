"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { Flag } from "lucide-react";
import { toast } from "sonner";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/motion";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { AdminPageHeader, cardClass } from "../page-header";
import { LoadMoreFooter } from "../data-table";
import { EmptyState } from "../empty-state";
import { FilterTabs } from "../filter-tabs";
import { ReasonDialog } from "../reason-dialog";
import { ReportCard, type ReportCardData } from "../report-card";
import type { ReportStatus } from "../status-badge";
import type { ReportTargetType } from "../labels";
import { formatCount } from "../format";

type Row = FunctionReturnType<typeof api.admin.listReports>["page"][number];
type Action = "none" | "hide_review" | "deactivate_listing" | "suspend_user";

const ACTIONS: { value: Action; label: string; hint: string; applies: (t: ReportTargetType) => boolean }[] = [
  { value: "none", label: "No enforcement", hint: "Record the outcome only.", applies: () => true },
  { value: "hide_review", label: "Hide the review", hint: "Removes it from the listing and recalculates the rating.", applies: (t) => t === "review" },
  { value: "deactivate_listing", label: "Deactivate the listing", hint: "Takes it out of search and notifies the host.", applies: (t) => t === "listing" },
  { value: "suspend_user", label: "Suspend the responsible user", hint: "The host, sender, reviewer or reported user.", applies: () => true },
];

export function actionsFor(t: ReportTargetType) {
  return ACTIONS.filter((a) => a.applies(t));
}

function toCard(r: Row): ReportCardData {
  const t = r.target;
  return {
    _id: r._id,
    targetType: r.targetType,
    reason: r.reason,
    details: r.details,
    status: r.status,
    resolution: r.resolution,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt,
    reporter: r.reporter ? { _id: r.reporter._id, name: r.reporter.name } : null,
    target: !t
      ? null
      : t.kind === "listing"
        ? { kind: "listing", listing: t.listing }
        : t.kind === "user"
          ? { kind: "user", user: t.user }
          : t.kind === "message"
            ? { kind: "message", content: t.content, createdAt: t.createdAt, sender: t.sender, listingId: t.listingId }
            : { kind: "review", rating: t.rating, comment: t.comment, hidden: t.hidden, listingId: t.listingId },
  };
}

export function ReportsConsole() {
  const [tab, setTab] = useState<ReportStatus>("open");
  const [resolving, setResolving] = useState<{ row: Row; dismiss: boolean } | null>(null);
  const [action, setAction] = useState<Action>("none");
  const overview = useQuery(api.admin.overview);
  const { results, status, loadMore } = usePaginatedQuery(api.admin.listReports, { status: tab }, { initialNumItems: 10 });
  const resolve = useMutation(api.admin.resolveReport);

  const tabs = [
    { value: "open" as const, label: "Open", count: overview ? formatCount(overview.openReports) : undefined },
    { value: "resolved" as const, label: "Resolved" },
    { value: "dismissed" as const, label: "Dismissed" },
  ];

  const open = (row: Row, dismiss: boolean) => {
    setAction("none");
    setResolving({ row, dismiss });
  };

  const confirm = async (note: string) => {
    if (!resolving) return;
    try {
      await resolve({
        reportId: resolving.row._id as Id<"reports">,
        resolution: note,
        action: resolving.dismiss ? "none" : action,
        dismiss: resolving.dismiss || undefined,
      });
      toast.success(resolving.dismiss ? "Report dismissed" : "Report resolved", {
        description: !resolving.dismiss && action !== "none" ? ACTIONS.find((a) => a.value === action)?.label : undefined,
      });
    } catch (e) {
      toast.error(errorMessage(e));
      throw e;
    }
  };

  const loading = status === "LoadingFirstPage";

  // Deep links from the Overview queue (#report-<id>): the cards render after the
  // client fetch, so the browser's own hash scroll has already run. Scroll once loaded.
  const scrolledToHash = useRef(false);
  useEffect(() => {
    if (loading || scrolledToHash.current) return;
    scrolledToHash.current = true;
    const hash = window.location.hash;
    if (!hash.startsWith("#report-")) return;
    const el = document.getElementById(hash.slice(1));
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }, [loading]);

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Reports" description="Reports from guests and hosts about listings, people, messages and reviews." />
      <FilterTabs id="reports" label="Report status" tabs={tabs} value={tab} onChange={setTab} />
      <div id="reports-panel" role="tabpanel" aria-busy={loading} className="space-y-3">
        {loading ? (
          [0, 1, 2].map((i) => (
            <div key={i} className={cn(cardClass, "space-y-3 p-5")}>
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-3 w-1/4" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          ))
        ) : results.length === 0 ? (
          <div className={cardClass}>
            <EmptyState
              icon={Flag}
              title={tab === "open" ? "No open reports" : `No ${tab} reports`}
              body={tab === "open" ? "Reports submitted from listings, profiles and messages land here." : "Closed reports are kept here for reference."}
            />
          </div>
        ) : (
          <>
            {results.map((r, i) => (
              <Reveal key={r._id} index={Math.min(i, 6)}>
                <ReportCard
                  report={toCard(r)}
                  actions={
                    r.status === "open" ? (
                      <>
                        <Button variant="ghost" className="press max-sm:h-11" onClick={() => open(r, true)}>
                          Dismiss
                        </Button>
                        <Button className="press max-sm:h-11" onClick={() => open(r, false)}>
                          Resolve
                        </Button>
                      </>
                    ) : undefined
                  }
                />
              </Reveal>
            ))}
            <div className={cardClass}>
              <LoadMoreFooter status={status} onLoadMore={() => loadMore(10)} count={results.length} className="border-t-0" />
            </div>
          </>
        )}
      </div>

      <ReasonDialog
        open={!!resolving}
        onOpenChange={(o) => !o && setResolving(null)}
        title={resolving?.dismiss ? "Dismiss report" : "Resolve report"}
        description={
          resolving?.dismiss
            ? "Close the report without enforcement. Your note is kept for the record."
            : "Choose what happens, then record a resolution note. Everything is written to the audit log."
        }
        confirmLabel={resolving?.dismiss ? "Dismiss" : "Resolve"}
        destructive={!resolving?.dismiss && action !== "none"}
        reasonLabel="Resolution note"
        placeholder={resolving?.dismiss ? "Why no action is needed." : "What you found and what you did."}
        onConfirm={confirm}
      >
        {resolving && !resolving.dismiss ? (
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium text-foreground">Action</legend>
            {actionsFor(resolving.row.targetType).map((a) => (
              <label
                key={a.value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors duration-fast",
                  action === a.value ? "border-primary bg-primary/[0.04]" : "border-border hover:bg-muted/60"
                )}
              >
                <input
                  type="radio"
                  name="report-action"
                  value={a.value}
                  checked={action === a.value}
                  onChange={() => setAction(a.value)}
                  className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">{a.label}</span>
                  <span className="block text-xs text-muted-foreground">{a.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}
      </ReasonDialog>
    </div>
  );
}
