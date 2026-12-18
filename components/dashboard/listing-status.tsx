import { cn } from "@/lib/utils";

export type ListingStatus = "active" | "inactive" | "pending" | "rejected";

export const LISTING_STATUS: Record<ListingStatus, { label: string; className: string }> = {
  active: { label: "Live", className: "bg-success/15 text-success" },
  pending: { label: "In review", className: "bg-warning/15 text-foreground" },
  rejected: { label: "Not approved", className: "bg-destructive/10 text-destructive" },
  inactive: { label: "Unpublished", className: "bg-muted text-muted-foreground" },
};

export function ListingStatusBadge({ status, className }: { status: ListingStatus; className?: string }) {
  const meta = LISTING_STATUS[status];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", meta.className, className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {meta.label}
    </span>
  );
}
