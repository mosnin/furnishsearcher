"use client";

import { useRef, type KeyboardEvent } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

const WORDS = ["", "Poor", "Fair", "Good", "Great", "Excellent"];

/** Accessible 1–5 star radio group (arrow keys move, Home/End jump). */
export function StarInput({
  value,
  onChange,
  label,
  labelledBy,
  size = "md",
  id,
}: {
  value: number;
  onChange: (n: number) => void;
  /** Accessible name; ignored when labelledBy points at a visible label. */
  label: string;
  labelledBy?: string;
  size?: "sm" | "md";
  id?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const icon = size === "md" ? "h-7 w-7" : "h-5 w-5";

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? Math.min(5, (value || 0) + 1)
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? Math.max(1, (value || 1) - 1)
          : e.key === "Home"
            ? 1
            : e.key === "End"
              ? 5
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(next);
    refs.current[next - 1]?.focus();
  }

  return (
    <div className="flex items-center gap-2">
      <div role="radiogroup" aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy} id={id} onKeyDown={onKey} className="flex items-center">
        {[1, 2, 3, 4, 5].map((n) => {
          const on = n <= value;
          return (
            <button
              key={n}
              ref={(el) => {
                refs.current[n - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              tabIndex={value ? (value === n ? 0 : -1) : n === 1 ? 0 : -1}
              onClick={() => onChange(n)}
              data-active={on}
              className={cn(
                "press pop flex items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                size === "md" ? "h-11 w-10" : "h-9 w-8"
              )}
            >
              <Star className={cn(icon, "transition-colors duration-fast", on ? "fill-warning text-warning" : "text-border")} aria-hidden />
            </button>
          );
        })}
      </div>
      {size === "md" && (
        <span className="min-w-[4.5rem] text-sm text-muted-foreground" aria-hidden>
          {WORDS[value] ?? ""}
        </span>
      )}
    </div>
  );
}
