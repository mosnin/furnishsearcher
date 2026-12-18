"use client";

import { useEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

let observer: IntersectionObserver | null = null;
function getObserver() {
  if (typeof window === "undefined") return null;
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.shown = "true";
            observer?.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
  }
  return observer;
}

interface RevealProps {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  /** Position in a staggered group; each step adds 60ms. */
  index?: number;
  delay?: number;
  variant?: "up" | "scale" | "blur";
  style?: CSSProperties;
}

/**
 * Fade-up reveal on first entry into the viewport (600ms, ease-out-expo, 20px rise).
 * One shared IntersectionObserver for the whole page; zero JS animation frames.
 */
export function Reveal({ children, as: Tag = "div", className, index = 0, delay = 0, variant = "up", style }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    const io = getObserver();
    if (!el || !io) return;
    io.observe(el);
    return () => io.unobserve(el);
  }, []);
  return (
    <Tag
      ref={ref}
      className={cn("reveal", variant === "scale" && "reveal-scale", variant === "blur" && "reveal-blur", className)}
      style={{ ...style, ["--reveal-delay" as string]: `${delay + Math.min(index, 12) * 60}ms` }}
    >
      {children}
    </Tag>
  );
}
