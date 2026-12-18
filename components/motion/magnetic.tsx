"use client";

import { useRef, type ReactNode, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

/**
 * Magnetic pull toward the cursor for primary CTAs. Pull strength 0.35 within
 * a 45px halo; eased release. Pointer devices only; no-op on touch.
 */
export function Magnetic({
  children,
  className,
  strength = 0.35,
  range = 45,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
  range?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const frame = useRef<number | null>(null);

  const onMove = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const inside = Math.abs(dx) < r.width / 2 + range && Math.abs(dy) < r.height / 2 + range;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.dataset.active = inside ? "true" : "false";
      el.style.transform = inside ? `translate3d(${dx * strength}px, ${dy * strength}px, 0)` : "";
    });
  };
  const reset = () => {
    const el = ref.current;
    if (!el) return;
    if (frame.current) cancelAnimationFrame(frame.current);
    el.dataset.active = "false";
    el.style.transform = "";
  };

  return (
    <span
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={reset}
      className={cn("magnetic inline-flex motion-reduce:transform-none", className)}
    >
      {children}
    </span>
  );
}
