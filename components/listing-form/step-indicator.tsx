import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StepDef, StepId } from "./schema";

/**
 * Horizontal stepper on desktop; compact "Step n of N" + progress bar on phones.
 * Steps the user may jump to are buttons; `errored` marks steps with invalid fields.
 */
export function StepIndicator({
  steps,
  current,
  reachable,
  errored = [],
  onSelect,
}: {
  steps: StepDef[];
  current: StepId;
  reachable: (id: StepId) => boolean;
  errored?: StepId[];
  onSelect: (id: StepId) => void;
}) {
  const index = steps.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Listing steps">
      <div className="sm:hidden">
        <p className="text-sm font-medium text-foreground">
          Step {index + 1} of {steps.length} <span className="text-muted-foreground">· {steps[index]?.label}</span>
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full origin-left bg-primary transition-transform duration-base ease-out-expo"
            style={{ transform: `scaleX(${(index + 1) / steps.length})` }}
          />
        </div>
      </div>
      <ol className="hidden flex-wrap items-center gap-1 sm:flex">
        {steps.map((step, i) => {
          const isCurrent = step.id === current;
          const done = i < index;
          const canGo = reachable(step.id) && !isCurrent;
          const hasError = errored.includes(step.id);
          return (
            <li key={step.id} className="flex items-center">
              <button
                type="button"
                disabled={!canGo}
                onClick={() => onSelect(step.id)}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "press flex min-h-[40px] items-center gap-2 rounded-full px-2.5 text-sm transition-colors duration-fast",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isCurrent ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground",
                  canGo && "hover:bg-accent hover:text-foreground",
                  !canGo && !isCurrent && "cursor-default"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    hasError
                      ? "bg-destructive text-destructive-foreground"
                      : isCurrent || done
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background text-muted-foreground"
                  )}
                  aria-hidden
                >
                  {done && !hasError ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                {step.label}
                {hasError && <span className="sr-only"> (has errors)</span>}
              </button>
              {i < steps.length - 1 && <span className="mx-0.5 h-px w-3 bg-border" aria-hidden />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
