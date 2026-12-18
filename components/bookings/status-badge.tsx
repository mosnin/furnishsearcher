import { cn } from "@/lib/utils";
import { STATUS_META, type StatusTone } from "./format";
import type { BookingStatus } from "./types";

const TONE: Record<StatusTone, { chip: string; dot: string }> = {
  info: { chip: "border-primary/15 bg-primary/5", dot: "bg-primary/60" },
  primary: { chip: "border-primary/20 bg-primary/10", dot: "bg-primary" },
  success: { chip: "border-success/25 bg-success/10", dot: "bg-success" },
  warning: { chip: "border-warning/30 bg-warning/10", dot: "bg-warning" },
  danger: { chip: "border-destructive/20 bg-destructive/5", dot: "bg-destructive" },
  muted: { chip: "border-border bg-muted", dot: "bg-muted-foreground/60" },
};

/** Booking status chip: tinted token background + colored dot, text stays foreground for contrast. */
export function StatusBadge({ status, className, size = "sm" }: { status: BookingStatus; className?: string; size?: "sm" | "xs" }) {
  const meta = STATUS_META[status];
  const tone = TONE[meta.tone];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border font-medium text-foreground",
        size === "sm" ? "px-2.5 py-0.5 text-xs" : "px-2 py-px text-[11px]",
        tone.chip,
        className
      )}
    >
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} />
      {meta.label}
    </span>
  );
}
