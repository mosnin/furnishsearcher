"use client";

import { DAY_MS, formatUtc } from "./dates";
import { cn } from "@/lib/utils";

export type DayStatus = "booked" | "unavailable" | null;
export interface DayState {
  disabled?: boolean;
  status?: DayStatus;
  /** Position within the selected range. */
  selected?: "start" | "end" | "middle" | "single" | null;
  today?: boolean;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * One month of UTC days. Read-only mode renders plain cells with spoken labels
 * ("Dec 12, booked"); select mode renders buttons.
 */
export function MonthCalendar({
  month,
  getDayState,
  onDayClick,
  onDayHover,
  className,
}: {
  /** UTC midnight of the 1st of the month. */
  month: number;
  getDayState: (day: number) => DayState;
  onDayClick?: (day: number) => void;
  onDayHover?: (day: number | null) => void;
  className?: string;
}) {
  const first = new Date(month);
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  const lead = first.getUTCDay();
  const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => Date.UTC(y, m, i + 1))];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const interactive = Boolean(onDayClick);

  return (
    <div className={cn("w-full", className)} onMouseLeave={onDayHover ? () => onDayHover(null) : undefined}>
      <p className="mb-2 text-center text-sm font-semibold text-foreground">{formatUtc(month, "MMMM yyyy")}</p>
      <div className="grid grid-cols-7" aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <span key={d} className="py-1 text-center text-[11px] font-medium text-muted-foreground">
            {d}
          </span>
        ))}
      </div>
      <div role="grid" aria-label={formatUtc(month, "MMMM yyyy")} className="space-y-0.5">
        {weeks.map((week, w) => (
          <div key={w} role="row" className="grid grid-cols-7">
            {week.map((day, i) => {
              if (day === null) return <span key={`e${i}`} role="gridcell" />;
              const s = getDayState(day);
              const statusText =
                s.status === "booked" ? "booked" : s.status === "unavailable" ? "unavailable" : s.disabled ? "not available" : "available";
              const label = `${WEEKDAY_NAMES[new Date(day).getUTCDay()]}, ${formatUtc(day, "MMMM d")}, ${statusText}${s.selected ? ", selected" : ""}`;
              const blocked = s.status === "booked" || s.status === "unavailable";
              const sel = s.selected;
              const cls = cn(
                "relative flex h-10 w-full items-center justify-center text-sm tabular-nums",
                sel === "middle" && "bg-primary/10",
                sel === "start" && "rounded-l-lg bg-primary text-primary-foreground",
                sel === "end" && "rounded-r-lg bg-primary text-primary-foreground",
                sel === "single" && "rounded-lg bg-primary text-primary-foreground",
                !sel && blocked && "text-muted-foreground line-through decoration-muted-foreground/60",
                !sel && s.status === "booked" && "bg-muted-foreground/15",
                !sel && s.status === "unavailable" && "bg-muted",
                !sel && !blocked && s.disabled && "text-muted-foreground/50",
                !sel && !blocked && !s.disabled && "text-foreground",
                s.today && !sel && "font-semibold underline underline-offset-4",
              );
              if (!interactive) {
                return (
                  <span key={day} role="gridcell" aria-label={label} className={cls}>
                    {new Date(day).getUTCDate()}
                  </span>
                );
              }
              return (
                <span
                  key={day}
                  role="gridcell"
                  className={cn(sel === "middle" && "bg-primary/10", sel === "start" && "rounded-l-lg", sel === "end" && "rounded-r-lg")}
                >
                  <button
                    type="button"
                    disabled={s.disabled || blocked}
                    aria-label={label}
                    aria-pressed={Boolean(sel)}
                    onClick={() => onDayClick?.(day)}
                    onMouseEnter={onDayHover ? () => onDayHover(day) : undefined}
                    className={cn(
                      cls,
                      "rounded-lg transition-colors duration-fast focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                      !sel && !blocked && !s.disabled && "hover:bg-secondary",
                    )}
                  >
                    {new Date(day).getUTCDate()}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export const nextDay = (day: number) => day + DAY_MS;
