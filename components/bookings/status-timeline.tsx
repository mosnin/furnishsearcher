import { format } from "date-fns";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtDay, STATUS_META } from "./format";
import type { BookingLite, BookingStatus } from "./types";

type StepState = "done" | "current" | "todo" | "stopped";
type Step = { key: string; label: string; date?: string };

const TERMINAL_BAD: BookingStatus[] = ["declined", "withdrawn", "cancelled", "expired"];

/** Index of the last milestone reached (0 requested .. 4 checked out). */
function reachedIndex(b: Pick<BookingLite, "status" | "respondedAt" | "confirmedAt">): number {
  switch (b.status) {
    case "requested":
      return 0;
    case "offered":
      return 0;
    case "accepted":
      return 1;
    case "confirmed":
      return 2;
    case "active":
      return 3;
    case "completed":
      return 4;
    default:
      return b.confirmedAt ? 2 : b.respondedAt ? 1 : 0;
  }
}

/**
 * requested -> pre-approved -> confirmed -> check-in -> check-out (ADR-004).
 * Special offers read "Offer sent -> Offer accepted". Declined/withdrawn/cancelled/expired
 * stop at the last milestone reached and end with a stop marker.
 */
export function StatusTimeline({
  booking,
  className,
}: {
  booking: Pick<BookingLite, "status" | "createdAt" | "respondedAt" | "confirmedAt" | "checkIn" | "checkOut">;
  className?: string;
}) {
  // sendOffer stamps respondedAt === createdAt; requests are answered later.
  const isOffer = booking.status === "offered" || (booking.respondedAt !== undefined && booking.respondedAt === booking.createdAt);
  const instant = (ms?: number) => (ms ? format(ms, "MMM d") : undefined);
  const steps: Step[] = [
    { key: "requested", label: isOffer ? "Offer sent" : "Requested", date: instant(booking.createdAt) },
    { key: "accepted", label: isOffer ? (booking.status === "offered" ? "Guest accepts" : "Offer accepted") : "Pre-approved", date: isOffer ? instant(booking.confirmedAt) : instant(booking.respondedAt) },
    { key: "confirmed", label: "Confirmed", date: instant(booking.confirmedAt) },
    { key: "active", label: "Check-in", date: fmtDay(booking.checkIn, "MMM d") },
    { key: "completed", label: "Check-out", date: fmtDay(booking.checkOut, "MMM d") },
  ];
  const reached = reachedIndex(booking);
  const stopped = TERMINAL_BAD.includes(booking.status);

  const items: (Step & { state: StepState })[] = stopped
    ? [
        ...steps.slice(0, reached + 1).map((s) => ({ ...s, state: "done" as const })),
        { key: "stop", label: STATUS_META[booking.status].label, state: "stopped" as const },
      ]
    : steps.map((s, i) => ({ ...s, state: i <= reached ? "done" : i === reached + 1 ? "current" : "todo" }));

  return (
    <ol className={cn("flex flex-col sm:flex-row sm:items-start", className)} aria-label="Booking progress">
      {items.map((s, i) => {
        const last = i === items.length - 1;
        return (
          <li key={s.key} className={cn("relative flex flex-1 gap-3 sm:flex-col sm:items-center sm:gap-2 sm:text-center", !last && "pb-5 sm:pb-0")}>
            {!last && (
              <span
                aria-hidden
                className={cn(
                  "absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-px sm:left-[calc(50%+16px)] sm:top-[11px] sm:h-px sm:w-[calc(100%-32px)]",
                  items[i + 1].state === "done" || items[i + 1].state === "stopped" ? "bg-primary" : "bg-border"
                )}
              />
            )}
            <span
              aria-current={s.state === "current" ? "step" : undefined}
              className={cn(
                "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                s.state === "done" && "border-primary bg-primary text-primary-foreground",
                s.state === "current" && "border-primary bg-background text-primary ring-4 ring-primary/10",
                s.state === "todo" && "border-border bg-background text-muted-foreground",
                s.state === "stopped" && "border-destructive/30 bg-destructive/10 text-destructive"
              )}
            >
              {s.state === "done" ? <Check className="h-3.5 w-3.5" aria-hidden /> : s.state === "stopped" ? <X className="h-3.5 w-3.5" aria-hidden /> : i + 1}
            </span>
            <span className="min-w-0">
              <span className={cn("block text-sm font-medium", s.state === "todo" ? "text-muted-foreground" : "text-foreground")}>{s.label}</span>
              {s.date && <span className="block text-xs text-muted-foreground">{s.date}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
