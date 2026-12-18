"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface StarRatingProps {
  rating: number;
  max?: number;
  size?: "sm" | "md" | "lg";
  interactive?: boolean;
  onChange?: (rating: number) => void;
  showNumeric?: boolean;
  /** Accessible name for the interactive radiogroup. */
  label?: string;
  className?: string;
}

const SIZE_MAP = { sm: "h-3.5 w-3.5", md: "h-5 w-5", lg: "h-7 w-7" };
const TEXT_SIZE_MAP = { sm: "text-xs", md: "text-sm", lg: "text-base" };

/**
 * Read-only: one image with a spoken label ("Rated 4.5 out of 5").
 * Interactive: a radiogroup with roving focus and arrow-key support.
 */
export function StarRating({
  rating,
  max = 5,
  size = "md",
  interactive = false,
  onChange,
  showNumeric = true,
  label = "Rating",
  className,
}: StarRatingProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const labelId = useId();
  const iconSize = SIZE_MAP[size];

  if (interactive) {
    const display = hovered ?? rating;
    const select = (v: number) => {
      const next = Math.min(max, Math.max(1, v));
      onChange?.(next);
      refs.current[next - 1]?.focus();
    };
    const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, value: number) => {
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        select(value + 1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        select(value - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        select(1);
      } else if (e.key === "End") {
        e.preventDefault();
        select(max);
      }
    };
    const focusIndex = rating > 0 ? rating - 1 : 0;
    return (
      <div className={cn("flex items-center gap-1", className)}>
        <span id={labelId} className="sr-only">
          {label}
        </span>
        <div role="radiogroup" aria-labelledby={labelId} className="flex items-center" onMouseLeave={() => setHovered(null)}>
          {Array.from({ length: max }, (_, i) => {
            const value = i + 1;
            const filled = value <= display;
            return (
              <button
                key={value}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                tabIndex={i === focusIndex ? 0 : -1}
                onMouseEnter={() => setHovered(value)}
                onClick={() => select(value)}
                onKeyDown={(e) => onKeyDown(e, value)}
                className="press inline-flex h-11 w-11 items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Star
                  className={cn(iconSize, "transition-colors duration-fast", filled ? "fill-warning text-warning" : "fill-transparent text-muted-foreground/40")}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
        {showNumeric && rating > 0 && (
          <span className={cn("ml-1 font-medium text-foreground", TEXT_SIZE_MAP[size])} aria-hidden="true">
            {hovered ?? rating}
          </span>
        )}
      </div>
    );
  }

  const rounded = Math.round(rating * 10) / 10;
  return (
    <div className={cn("flex items-center gap-0.5", className)}>
      <span role="img" aria-label={`Rated ${rounded} out of ${max}`} className="flex items-center gap-0.5">
        {Array.from({ length: max }, (_, i) => {
          const value = i + 1;
          const fill = Math.max(0, Math.min(1, rating - i));
          return (
            <span key={value} className="relative inline-flex" aria-hidden="true">
              <Star className={cn(iconSize, "fill-transparent text-muted-foreground/30")} />
              {fill > 0 && (
                <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill >= 0.75 ? 100 : fill >= 0.25 ? 50 : 0}%` }}>
                  <Star className={cn(iconSize, "fill-warning text-warning")} />
                </span>
              )}
            </span>
          );
        })}
      </span>
      {showNumeric && rating > 0 && (
        <span className={cn("ml-1.5 font-semibold text-foreground", TEXT_SIZE_MAP[size])} aria-hidden="true">
          {rounded.toFixed(1)}
        </span>
      )}
    </div>
  );
}

export default StarRating;
