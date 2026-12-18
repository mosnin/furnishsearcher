"use client";

import { X } from "lucide-react";
import type { IntentChip } from "@/lib/intent";
import { cn } from "@/lib/utils";

interface IntentChipsProps {
  chips: IntentChip[];
  onRemove?: (key: IntentChip["key"]) => void;
  /** Optional leading label, e.g. "We understood". */
  label?: string;
  tone?: "default" | "inverted";
  className?: string;
}

/** Interpreted search facets as removable chips (spring-in, 40ms stagger). */
export function IntentChips({ chips, onRemove, label, tone = "default", className }: IntentChipsProps) {
  if (chips.length === 0) return null;
  const inverted = tone === "inverted";
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {label && (
        <span className={cn("text-xs font-medium", inverted ? "text-white/70" : "text-muted-foreground")}>{label}</span>
      )}
      <ul className="flex flex-wrap items-center gap-1.5" aria-label={label ?? "Search filters"}>
        {chips.map((chip, i) => (
          <li
            key={chip.key}
            className="chip-in"
            style={{ ["--i" as string]: i }}
          >
            <span
              className={cn(
                "inline-flex h-8 items-center gap-1 rounded-full border pl-3 text-xs font-medium",
                onRemove ? "pr-1" : "pr-3",
                inverted
                  ? "border-white/25 bg-white/10 text-white"
                  : "border-border bg-secondary text-secondary-foreground"
              )}
            >
              {chip.label}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(chip.key)}
                  className={cn(
                    "press relative inline-flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-fast",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    // 44px hit area without changing the visual size.
                    "after:absolute after:-inset-2.5 after:content-['']",
                    inverted ? "hover:bg-white/20" : "hover:bg-foreground/10"
                  )}
                  aria-label={`Remove ${chip.label}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
