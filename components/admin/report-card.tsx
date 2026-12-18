import Link from "next/link";
import { ExternalLink, EyeOff, MessageSquare, Star, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { cardClass } from "./page-header";
import { Thumb } from "./media";
import { ListingStatusBadge, ReportStatusBadge, RoleBadge, StatusPill, type ListingStatus, type ReportStatus, type Role } from "./status-badge";
import { REPORT_REASON_LABEL, TARGET_LABEL, type ReportReason, type ReportTargetType } from "./labels";
import { formatDateTime, formatRelative } from "./format";

type TargetUser = { _id: string; name: string; email: string; role: Role; suspended: boolean };

export type ReportTarget =
  | { kind: "listing"; listing: { _id: string; title: string; city: string; state: string; photo: string | null; status: ListingStatus } | null }
  | { kind: "user"; user: TargetUser }
  | { kind: "message"; content: string; createdAt: number; sender: TargetUser | null; listingId?: string }
  | { kind: "review"; rating: number; comment: string; hidden: boolean; listingId: string }
  | null;

export interface ReportCardData {
  _id: string;
  targetType: ReportTargetType;
  reason: ReportReason;
  details?: string;
  status: ReportStatus;
  resolution?: string;
  createdAt: number;
  resolvedAt?: number;
  reporter: { _id: string; name: string } | null;
  target: ReportTarget;
}

const linkCls =
  "inline-flex min-h-11 items-center gap-1 rounded-lg text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0";

function TargetSummary({ target, type }: { target: ReportTarget; type: ReportTargetType }) {
  if (!target) {
    return <p className="text-sm text-muted-foreground">The reported {TARGET_LABEL[type].toLowerCase()} no longer exists.</p>;
  }
  switch (target.kind) {
    case "listing":
      return target.listing ? (
        <div className="flex items-center gap-3">
          <Thumb src={target.listing.photo} className="h-12 w-16" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-foreground">{target.listing.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {target.listing.city}, {target.listing.state}
            </p>
          </div>
          <ListingStatusBadge status={target.listing.status} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Listing deleted.</p>
      );
    case "user":
      return (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <UserRound className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="font-medium text-foreground">{target.user.name}</span>
          <span className="min-w-0 break-all text-sm text-muted-foreground">{target.user.email}</span>
          <RoleBadge role={target.user.role} />
          {target.user.suspended ? <StatusPill tone="danger">Suspended</StatusPill> : null}
        </div>
      );
    case "message":
      return (
        <div>
          <p className="flex items-start gap-2 break-words text-xs text-muted-foreground">
            <MessageSquare className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="min-w-0">
            From {target.sender ? `${target.sender.name} (${target.sender.email})` : "deleted user"} · {formatDateTime(target.createdAt)}</span>
          </p>
          <blockquote className="mt-2 whitespace-pre-line break-words border-l-2 border-border pl-3 text-sm text-foreground">{target.content}</blockquote>
        </div>
      );
    case "review":
      return (
        <div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Star className="h-3.5 w-3.5" aria-hidden />
            {target.rating} of 5
            {target.hidden ? (
              <span className="inline-flex items-center gap-1">
                · <EyeOff className="h-3.5 w-3.5" aria-hidden /> hidden
              </span>
            ) : null}
          </p>
          <blockquote className="mt-2 whitespace-pre-line break-words border-l-2 border-border pl-3 text-sm text-foreground">{target.comment}</blockquote>
        </div>
      );
  }
}

function targetHref(t: ReportTarget): { href: string; label: string } | null {
  if (!t) return null;
  if (t.kind === "listing" && t.listing) return { href: `/listings/${t.listing._id}`, label: "View listing" };
  if (t.kind === "user" && t.user.role === "landlord" && !t.user.suspended) return { href: `/landlords/${t.user._id}`, label: "Host profile" };
  if ((t.kind === "message" || t.kind === "review") && t.listingId) return { href: `/listings/${t.listingId}`, label: "Related listing" };
  return null;
}

/** One report with its target summary. Actions are passed in so the card stays presentational. */
export function ReportCard({ report: r, actions, className }: { report: ReportCardData; actions?: React.ReactNode; className?: string }) {
  const link = targetHref(r.target);
  return (
    <article id={`report-${r._id}`} className={cn(cardClass, "min-w-0 scroll-mt-24 p-4 focus:outline-none focus:ring-2 focus:ring-ring sm:p-5", className)} aria-labelledby={`report-${r._id}-title`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={`report-${r._id}-title`} className="font-semibold text-foreground">
            {REPORT_REASON_LABEL[r.reason]}
            <span className="font-normal text-muted-foreground"> · {TARGET_LABEL[r.targetType]}</span>
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Reported by {r.reporter?.name ?? "a deleted user"} · <time dateTime={new Date(r.createdAt).toISOString()} title={formatDateTime(r.createdAt)}>{formatRelative(r.createdAt)}</time>
          </p>
        </div>
        <ReportStatusBadge status={r.status} />
      </header>

      {r.details ? <p className="mt-3 whitespace-pre-line break-words text-sm text-foreground">&ldquo;{r.details}&rdquo;</p> : null}

      <div className="mt-4 rounded-lg bg-muted/50 p-3">
        <TargetSummary target={r.target} type={r.targetType} />
        {link ? (
          <Link href={link.href} target="_blank" rel="noopener noreferrer" className={cn(linkCls, "mt-2")}>
            {link.label} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            <span className="sr-only">(opens in new tab)</span>
          </Link>
        ) : null}
      </div>

      {r.status !== "open" && r.resolution ? (
        <div className="mt-4 text-sm">
          <p className="font-medium text-foreground">
            {r.status === "dismissed" ? "Dismissed" : "Resolved"}
            {r.resolvedAt ? <span className="font-normal text-muted-foreground"> · {formatDateTime(r.resolvedAt)}</span> : null}
          </p>
          <p className="mt-1 whitespace-pre-line break-words text-muted-foreground">{r.resolution}</p>
        </div>
      ) : null}

      {actions ? <footer className="mt-4 flex flex-wrap justify-end gap-2">{actions}</footer> : null}
    </article>
  );
}
