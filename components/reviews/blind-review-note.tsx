import { EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** Explains the two-way blind reveal (ADR-004). */
export function BlindReviewNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex gap-2 rounded-lg bg-muted/70 p-3 text-xs text-muted-foreground", className)}>
      <EyeOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        Reviews are blind. Neither side sees the other&apos;s review until both are submitted or the 14-day review window closes, so you can be honest
        without worrying about a retaliatory review.
      </span>
    </p>
  );
}
