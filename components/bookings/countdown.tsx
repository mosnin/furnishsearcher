"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtExpiresIn } from "./format";

/** Live "Expires in 1d 4h" label; turns warning-toned under 6 hours. Updates every 30s. */
export function ExpiresCountdown({ expiresAt, className }: { expiresAt: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const left = expiresAt - now;
  const urgent = left > 0 && left < 6 * 3_600_000;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        left <= 0 ? "bg-muted text-muted-foreground" : urgent ? "bg-warning/15 text-foreground" : "bg-secondary text-secondary-foreground",
        className
      )}
    >
      <Clock className="h-3 w-3" aria-hidden />
      <span suppressHydrationWarning>{fmtExpiresIn(expiresAt, now)}</span>
    </span>
  );
}
