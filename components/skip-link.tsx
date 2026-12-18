"use client";
import type { MouseEvent } from "react";

/**
 * "Skip to content" for public pages, matching the dashboard's link: off
 * screen until it receives keyboard focus. Public pages render their own
 * `<main>`, so the link focuses the first one instead of relying on an id.
 */
export function SkipLink({ className = "w-skip-link" }: { className?: string }) {
  function skip(event: MouseEvent<HTMLAnchorElement>) {
    const target =
      document.getElementById("main-content") ??
      document.querySelector<HTMLElement>("main");
    if (!target) return;
    event.preventDefault();
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }
  return (
    <a href="#main-content" className={className} onClick={skip}>
      Skip to content
    </a>
  );
}
