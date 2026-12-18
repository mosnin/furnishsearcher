"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@/lib/utils";

/** The semantic state changes immediately; only its duplicate visual label transitions. */
export function MotionText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const [visible, setVisible] = useState(text);
  const [phase, setPhase] = useState("settled");
  const current = useRef(text);
  useEffect(() => {
    if (current.current === text) return;
    current.current = text;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(text);
      setPhase("settled");
      return;
    }
    setPhase("exit");
    let frame = 0;
    const timer = window.setTimeout(() => {
      setVisible(text);
      setPhase("enter");
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => setPhase("settled"));
      });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
    };
  }, [text]);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      if (media.matches) {
        setVisible(current.current);
        setPhase("settled");
      }
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="t-text-swap" data-phase={phase}>
        {visible}
      </span>
    </span>
  );
}

export function NumberPop({
  value,
  className,
}: {
  value: string | number;
  className?: string;
}) {
  return (
    <span className={cn("t-digit-group", className)}>
      {/* The one readable copy: screen readers, innerText and copy read it once. */}
      <span className="t-digit-value">{value}</span>
      {/* Animated digits draw through ::before, so they add no text at all. */}
      <span key={String(value)} aria-hidden="true" className="t-digit-visual">
        {String(value)
          .split("")
          .map((digit, index) => (
            <span
              key={index}
              className="t-digit"
              data-digit={digit}
              style={{ "--digit-index": Math.min(index, 5) } as CSSProperties}
            />
          ))}
      </span>
    </span>
  );
}

export function SuccessCheck({
  label = "Saved",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn("t-success-check", className)}
      role="img"
      aria-label={label}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="m5 12 4 4L19 6"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/* ---- Reveal on scroll: one IntersectionObserver shared by every Reveal on the page. ---- */
type RevealTarget = { armed: boolean; reveal: () => void; arm: () => void };
let revealObserver: IntersectionObserver | null = null;
const revealTargets = new Map<Element, RevealTarget>();

function sharedRevealObserver() {
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const target = revealTargets.get(entry.target);
        if (!target) continue;
        // The first report says where the element starts. Only content that starts below
        // the visible area is hidden and armed; anything on screen or above stays as rendered.
        // Not intersecting yet not above the top edge means it sits below the window or
        // below a scrolling ancestor's visible area.
        const startsBelow =
          !entry.isIntersecting &&
          entry.boundingClientRect.bottom > (entry.rootBounds?.top ?? 0);
        if (!target.armed && startsBelow) {
          target.armed = true;
          target.arm();
          continue;
        }
        if (target.armed && !entry.isIntersecting) continue;
        revealTargets.delete(entry.target);
        revealObserver?.unobserve(entry.target);
        if (target.armed) target.reveal();
      }
    });
  }
  return revealObserver;
}

/** Number of elements the shared observer is still watching. Exposed for tests. */
export function pendingRevealCount() {
  return revealTargets.size;
}

/**
 * Attach to an element that also carries the `t-reveal` class. Server HTML and no-JS visitors
 * see the content as rendered. After hydration, only an element that starts below the visible
 * area (of the window, or of a scrolling ancestor) is hidden with `data-revealed="false"`; it
 * settles in once (`"true"`) when it scrolls into view. Anything already on screen, and
 * everything under reduced motion, is never hidden.
 */
export function useReveal<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return observeReveal(element);
  }, []);
  return ref;
}

/** The effect behind useReveal, for elements not rendered through React. Returns a cleanup. */
export function observeReveal(element: HTMLElement): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
    return () => {};
  const observer = sharedRevealObserver();
  revealTargets.set(element, {
    armed: false,
    arm: () => {
      element.dataset.revealed = "false";
    },
    reveal: () => {
      element.dataset.revealed = "true";
    },
  });
  observer.observe(element);
  return () => {
    revealTargets.delete(element);
    observer.unobserve(element);
    if (element.dataset.revealed === "false") delete element.dataset.revealed;
  };
}

/**
 * Reveal on scroll for public sections (01 section 12): home showcase and story blocks,
 * content-page sections, and search results appended by "load more". Not for property
 * sections or dashboards. `index` staggers siblings by 35ms each.
 */
export function Reveal({
  children,
  className,
  as = "div",
  index,
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article" | "li" | "header";
  index?: number;
}) {
  const ref = useReveal<HTMLElement>();
  const Tag = as as ElementType;
  return (
    <Tag
      ref={ref}
      className={cn("t-reveal", className)}
      style={
        index === undefined
          ? undefined
          : ({ "--reveal-index": Math.min(index, 8) } as CSSProperties)
      }
    >
      {children}
    </Tag>
  );
}

/**
 * A 2px ink bar under the public header that tracks how far the page has been read. For legal
 * pages and long guides. Decorative (aria-hidden). Pass `target` to follow an inner scroll
 * container instead of the window; render it as that container's first child.
 */
export function ScrollProgress({
  target,
  className,
}: {
  target?: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const scroller = target?.current ?? null;
    let frame = 0;
    const update = () => {
      frame = 0;
      const source = scroller ?? document.documentElement;
      const max = source.scrollHeight - source.clientHeight;
      const top = scroller ? scroller.scrollTop : window.scrollY;
      const progress = max > 0 ? Math.min(1, Math.max(0, top / max)) : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${progress})`;
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    const eventTarget: HTMLElement | Window = scroller ?? window;
    eventTarget.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    resize?.observe(scroller ?? document.body);
    return () => {
      eventTarget.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      resize?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [target]);
  return (
    <div
      className={cn(
        "t-scroll-progress",
        target && "t-scroll-progress--contained",
        className,
      )}
      aria-hidden="true"
    >
      <span ref={bar} />
    </div>
  );
}

/** Loading placeholder shaped like the public property card. Pulses once, never loops. */
export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("t-card-skeleton", className)} aria-hidden="true">
      <span className="t-skeleton" />
      <span className="t-skeleton" />
      <span className="t-skeleton" />
    </div>
  );
}

/** A grid of card skeletons with one polite status label for assistive technology. */
export function CardSkeletonGrid({
  count = 6,
  columns = 3,
  label = "Loading rentals…",
  className,
}: {
  count?: number;
  columns?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("t-card-skeleton-grid", className)}
      role="status"
      style={{ "--skeleton-columns": columns } as CSSProperties}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

/** Counter animation is a visual reel. Its accessible value always reads the actual current number. */
export function SpinningCounter({ value }: { value: number }) {
  const digits = String(Math.max(0, Math.round(value))).split("");
  return (
    <span className="t-reel">
      <span className="sr-only">{value}</span>
      <span className="t-reel-visual" aria-hidden="true" key={value}>
        {digits.map((digit, index) => (
          <span className="t-reel-col" key={index}>
            <span
              className="t-reel-strip"
              style={
                {
                  "--reel-target": Number(digit),
                  "--digit-index": index,
                } as CSSProperties
              }
            >
              {Array.from({ length: Number(digit) + 1 }, (_, n) => (
                <span className="t-reel-digit" key={n}>
                  {n}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

/** Explicitly labeled specimens for effects that have no truthful product data surface yet. */
export function MotionSamples() {
  const [expanded, setExpanded] = useState(false),
    [count, setCount] = useState(12),
    [success, setSuccess] = useState(false),
    [error, setError] = useState(0),
    [stacked, setStacked] = useState(false),
    [morph, setMorph] = useState(false);
  return (
    <section className="ds-motion-workshop" aria-label="Motion specimens">
      <header>
        <h2>Motion specimens</h2>
        <p>
          These controls affect only this component workshop. They do not create
          messages, payments or rental activity.
        </p>
      </header>
      <div className="ds-motion-grid">
        <article>
          <h3>Card resize & panel reveal</h3>
          <button
            className="ds-button ds-button--secondary"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            Resize specimen
          </button>
          <div className="t-resize ds-motion-resize" data-expanded={expanded}>
            <span>Sample card</span>
            {expanded && (
              <div className="t-content-reveal">
                <p>Additional sample details are revealed.</p>
              </div>
            )}
          </div>
        </article>
        <article>
          <h3>Text swap & number feedback</h3>
          <button
            className="ds-button ds-button--secondary"
            onClick={() => setCount((n) => n + 1)}
          >
            Change sample value
          </button>
          <p>
            <MotionText
              text={count % 2 ? "Updated sample" : "Current sample"}
            />{" "}
            <NumberPop value={count} />
          </p>
          <SpinningCounter value={count} />
        </article>
        <article>
          <h3>Success & error feedback</h3>
          <button
            className="ds-button ds-button--secondary"
            onClick={() => setSuccess((v) => !v)}
          >
            Toggle sample success
          </button>
          {success && (
            <p>
              <SuccessCheck label="Sample succeeded" /> Sample succeeded
            </p>
          )}
          <button
            className="ds-button ds-button--secondary"
            onClick={() => setError((n) => n + 1)}
          >
            Show sample error
          </button>
          {error > 0 && (
            <p key={error} className="t-error-shake" role="status">
              Sample validation message
            </p>
          )}
        </article>
        <article>
          <h3>Banner stacking</h3>
          <button
            className="ds-button ds-button--secondary"
            aria-expanded={stacked}
            onClick={() => setStacked((v) => !v)}
          >
            Spread sample banners
          </button>
          <div className="t-stack ds-motion-stack" data-spread={stacked}>
            {[0, 1, 2].map((n) => (
              <div
                key={n}
                className="t-stack-banner"
                style={{ "--stack-index": n } as CSSProperties}
              >
                Sample banner {n + 1}
              </div>
            ))}
          </div>
        </article>
        <article>
          <h3>Avatar group hover</h3>
          <p>Sample initials, not team or support availability.</p>
          <div className="t-avatar-group">
            {["A", "B", "C"].map((initial) => (
              <button
                key={initial}
                className="t-avatar"
                aria-label={`Sample avatar ${initial}`}
              >
                {initial}
              </button>
            ))}
          </div>
        </article>
        <article>
          <h3>Learn more hover</h3>
          <a href="#dashboard-main" className="ds-button ds-button--ghost">
            Return to library top{" "}
            <span className="t-learn-arrow" aria-hidden="true">
              →
            </span>
          </a>
        </article>
        <article>
          <h3>Dropdown menu morph</h3>
          <div className="ds-motion-morph-anchor">
            <div className="t-morph" data-open={morph}>
              <div className="t-morph-menu" inert={!morph}>
                <button
                  className="ds-button ds-button--ghost"
                  onClick={() => setMorph(false)}
                >
                  Close sample menu
                </button>
                <p>Sample menu surface</p>
              </div>
              <button
                className="t-morph-plus"
                aria-expanded={morph}
                aria-label="Open sample morph menu"
                onClick={() => setMorph(true)}
                tabIndex={morph ? -1 : 0}
              >
                +
              </button>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
