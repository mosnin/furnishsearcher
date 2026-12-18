import { useId } from "react";
import Link from "next/link";
import { ChevronRight, ClipboardCheck, Flag, Inbox, PartyPopper } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { cardClass } from "./page-header";
import { Thumb } from "./media";
import { formatRelative } from "./format";
import { REPORT_REASON_LABEL, TARGET_LABEL, type ReportReason, type ReportTargetType } from "./labels";

export interface AttentionListing {
  _id: string;
  title: string;
  city: string;
  state: string;
  photo?: string | null;
  hostName?: string | null;
  createdAt: number;
}
export interface AttentionReport {
  _id: string;
  reason: ReportReason;
  targetType: ReportTargetType;
  targetTitle?: string | null;
  createdAt: number;
}

function Group({
  icon: Icon,
  title,
  count,
  href,
  hrefLabel,
  children,
}: {
  icon: typeof Flag;
  title: string;
  count: string;
  href: string;
  hrefLabel: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
          {title}
          <span className="rounded-full bg-secondary px-2 py-px text-xs tabular-nums text-foreground">{count}</span>
        </h3>
        <Link
          href={href}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
        >
          {hrefLabel}
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      {children}
    </div>
  );
}

const rowLink =
  "flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 transition-colors duration-fast hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** "Needs attention" queue: pending listings, open reports, new inbound, each with direct links. */
export function AttentionQueue({
  listings,
  reports,
  pendingCount,
  reportCount,
  inboundCount,
  loading,
  className,
}: {
  listings?: AttentionListing[];
  reports?: AttentionReport[];
  pendingCount: string;
  reportCount: string;
  inboundCount: string;
  loading?: boolean;
  className?: string;
}) {
  const titleId = useId();
  const allClear = !loading && !listings?.length && !reports?.length && inboundCount === "0";
  return (
    <section className={cn(cardClass, "p-4 sm:p-5", className)} aria-labelledby={titleId}>
      <h2 id={titleId} className="text-base font-semibold text-foreground">
        Needs attention
      </h2>
      {allClear ? (
        <div className="flex flex-col items-center py-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-foreground">
            <PartyPopper className="h-5 w-5" aria-hidden />
          </span>
          <p className="mt-3 font-medium text-foreground">Queue is clear</p>
          <p className="mt-1 text-sm text-muted-foreground">No pending listings, open reports or new messages.</p>
        </div>
      ) : (
        <div className="mt-3 divide-y divide-border">
          <Group icon={ClipboardCheck} title="Listings to review" count={pendingCount} href="/dashboard/admin/listings" hrefLabel="Review">
            {loading ? (
              <ul className="mt-2 space-y-2">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="flex items-center gap-3 px-2">
                    <Skeleton className="h-10 w-14 rounded-lg" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-2/3" />
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : listings?.length ? (
              <ul className="mt-2">
                {listings.map((l) => (
                  <li key={l._id}>
                    <Link href={`/dashboard/admin/listings?review=${l._id}`} className={rowLink}>
                      <Thumb src={l.photo} className="h-10 w-14" sizes="56px" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">{l.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {l.city}, {l.state}
                          {l.hostName ? ` · ${l.hostName}` : ""} · {formatRelative(l.createdAt)}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 px-2 text-sm text-muted-foreground">Nothing waiting for review.</p>
            )}
          </Group>
          <Group icon={Flag} title="Open reports" count={reportCount} href="/dashboard/admin/reports" hrefLabel="Triage">
            {loading ? (
              <Skeleton className="mx-2 mt-2 h-4 w-1/2" />
            ) : reports?.length ? (
              <ul className="mt-2">
                {reports.map((r) => (
                  <li key={r._id}>
                    <Link href={`/dashboard/admin/reports#report-${r._id}`} className={rowLink}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {REPORT_REASON_LABEL[r.reason]} · {TARGET_LABEL[r.targetType]}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {r.targetTitle ? `${r.targetTitle} · ` : ""}
                          {formatRelative(r.createdAt)}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 px-2 text-sm text-muted-foreground">No open reports.</p>
            )}
          </Group>
          <Group icon={Inbox} title="New inbound" count={inboundCount} href="/dashboard/admin/inbound" hrefLabel="Open inbox" />
        </div>
      )}
    </section>
  );
}
