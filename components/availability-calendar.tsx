"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MonthCalendar, type DayState } from "@/components/listing/month-calendar";
import { DAY_MS, addMonthsUtc, formatUtc, monthStartUtc, renderTodayUtc, type DayRange } from "@/components/listing/dates";
import { cn } from "@/lib/utils";

export interface CalendarBlock {
  _id?: string;
  /** UTC midnight, inclusive. */
  startDate: number;
  /** UTC midnight, exclusive. */
  endDate: number;
  type: string;
  note?: string;
}

interface AvailabilityCalendarProps {
  blocks: readonly CalendarBlock[];
  /** Confirmed stays (api.bookings.bookedRanges); shown as booked. */
  bookedRanges?: readonly DayRange[];
  /** Read-only calendars start here (or today, whichever is later). */
  availableFrom?: number;
  /** Hosts can only add "unavailable" blocks; the type argument is kept for older callers. */
  onAddBlock?: (startDate: number, endDate: number, type: "unavailable" | "booked") => void;
  onRemoveBlock?: (id: string) => void;
  editable?: boolean;
  /** Months shown side by side from the sm breakpoint. */
  months?: 1 | 2;
  className?: string;
}

/**
 * Availability calendar on UTC days. Read-only (public listing) cells are not
 * interactive and announce their state; editable (host) mode selects a range
 * and blocks it.
 */
export function AvailabilityCalendar({
  blocks,
  bookedRanges = [],
  availableFrom,
  onAddBlock,
  onRemoveBlock,
  editable = false,
  months = 2,
  className,
}: AvailabilityCalendarProps) {
  // Time-zone independent so the server-rendered calendar hydrates identically.
  const today = renderTodayUtc();
  const firstMonth = monthStartUtc(editable ? today : Math.max(today, availableFrom ?? today));
  const [offset, setOffset] = useState(0);
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null); // exclusive
  const [hover, setHover] = useState<number | null>(null);

  const ranges = useMemo(() => {
    const out: { start: number; end: number; status: "booked" | "unavailable" }[] = [];
    for (const b of blocks) out.push({ start: b.startDate, end: b.endDate, status: b.type === "booked" ? "booked" : "unavailable" });
    for (const r of bookedRanges) out.push({ start: r.start, end: r.end, status: "booked" });
    return out;
  }, [blocks, bookedRanges]);

  const statusOf = (day: number) => {
    let s: "booked" | "unavailable" | null = null;
    for (const r of ranges) {
      if (day >= r.start && day < r.end) {
        if (r.status === "booked") return "booked";
        s = "unavailable";
      }
    }
    return s;
  };

  const notYet = (day: number) => day < today || (!editable && availableFrom !== undefined && day < availableFrom);

  const previewEnd = selStart !== null && selEnd === null && hover !== null && hover >= selStart ? hover + DAY_MS : selEnd;
  const getDayState = (day: number): DayState => {
    let selected: DayState["selected"] = null;
    if (selStart !== null) {
      const end = previewEnd ?? selStart + DAY_MS;
      if (day >= selStart && day < end) {
        const isFirst = day === selStart;
        const isLast = day === end - DAY_MS;
        selected = isFirst && isLast ? "single" : isFirst ? "start" : isLast ? "end" : "middle";
      }
    }
    return { disabled: notYet(day), status: statusOf(day), selected, today: day === today };
  };

  const onDayClick = (day: number) => {
    if (selStart === null || selEnd !== null) {
      setSelStart(day);
      setSelEnd(null);
    } else if (day < selStart) {
      // Clicking earlier keeps the first-clicked day inside the range.
      setSelEnd(selStart + DAY_MS);
      setSelStart(day);
    } else {
      setSelEnd(day + DAY_MS);
    }
  };

  const clearSel = () => {
    setSelStart(null);
    setSelEnd(null);
  };

  const monthsShown = Array.from({ length: months }, (_, i) => addMonthsUtc(firstMonth, offset + i));
  const canEditSelect = editable && Boolean(onAddBlock);

  return (
    <div className={cn("select-none", className)}>
      <div className="mb-2 flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setOffset((o) => Math.max(0, o - 1))}
          disabled={offset === 0}
          aria-label="Previous month"
          className="press h-11 w-11"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <span className="sr-only" aria-live="polite">
          Showing {monthsShown.map((m) => formatUtc(m, "MMMM yyyy")).join(" and ")}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setOffset((o) => Math.min(24, o + 1))}
          disabled={offset >= 24}
          aria-label="Next month"
          className="press h-11 w-11"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className={cn("grid gap-6", months === 2 && "sm:grid-cols-2")}>
        {monthsShown.map((m, i) => (
          <MonthCalendar
            key={m}
            month={m}
            getDayState={getDayState}
            onDayClick={canEditSelect ? onDayClick : undefined}
            onDayHover={canEditSelect && selStart !== null && selEnd === null ? setHover : undefined}
            className={cn(i > 0 && "hidden sm:block")}
          />
        ))}
      </div>

      <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-border bg-card" aria-hidden="true" />
          Available
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-border bg-muted-foreground/15" aria-hidden="true" />
          Booked
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-border bg-muted" aria-hidden="true" />
          Unavailable
        </li>
      </ul>

      {canEditSelect && (
        <div className="mt-6 space-y-4">
          {selStart !== null && selEnd === null && <p className="text-sm text-muted-foreground">Pick the last day to block.</p>}
          {selStart !== null && selEnd !== null && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-foreground">
                {formatUtc(selStart)} – {formatUtc(selEnd - DAY_MS)}
              </p>
              <Button
                size="sm"
                onClick={() => {
                  onAddBlock?.(selStart, selEnd, "unavailable");
                  clearSel();
                }}
                className="press gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Block dates
              </Button>
              <Button size="sm" variant="ghost" onClick={clearSel}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}

      {editable && blocks.length > 0 && (
        <div className="mt-6 space-y-2 border-t border-border pt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Blocked periods</p>
          <ul className="space-y-2">
            {blocks.map((block, i) => (
              <li key={block._id ?? i} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      block.type === "booked" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    )}
                  >
                    {block.type === "booked" ? "Booked" : "Unavailable"}
                  </span>
                  <span className="text-sm text-foreground">
                    {formatUtc(block.startDate)} – {formatUtc(block.endDate - DAY_MS)}
                  </span>
                  {block.note && <span className="truncate text-xs text-muted-foreground">{block.note}</span>}
                </div>
                {onRemoveBlock && block._id && block.type !== "booked" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="press h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => onRemoveBlock(block._id!)}
                    aria-label={`Remove block ${formatUtc(block.startDate)} to ${formatUtc(block.endDate - DAY_MS)}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default AvailabilityCalendar;
