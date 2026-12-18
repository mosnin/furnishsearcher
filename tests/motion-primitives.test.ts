import React from "react";
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// There is no vitest alias config; stand in for "@/lib/utils" (clsx + tailwind-merge).
vi.mock("@/lib/utils", () => ({
  cn: (...names: unknown[]) => names.filter(Boolean).join(" "),
}));

type Motion = typeof import("../components/public-experience/motion");

const css = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const motionCss = css("components/ui-system/motion.css");
const experienceCss = css("components/public-experience/experience.css");
const stylesCss = css("components/ui-system/styles.css");

/** Text of every `@media (prefers-reduced-motion: reduce)` block in a stylesheet. */
function reducedMotionBlocks(source: string) {
  const blocks: string[] = [];
  const pattern = /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{/g;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    let depth = 1;
    let index = match.index + match[0].length;
    while (depth > 0 && index < source.length) {
      if (source[index] === "{") depth++;
      if (source[index] === "}") depth--;
      index++;
    }
    blocks.push(source.slice(match.index, index));
  }
  return blocks.join("\n");
}

describe("motion tokens and stylesheet hygiene", () => {
  it("defines the motion tokens only in motion.css", () => {
    expect(motionCss).toMatch(/--motion-scale:\s*0\.98/);
    for (const [name, source] of [
      ["experience.css", experienceCss],
      ["styles.css", stylesCss],
      ["globals.css", css("app/globals.css")],
    ]) {
      expect(source, name).not.toMatch(/--motion-[a-z]+\s*:/);
    }
  });

  it("removes the dead duplicate heart animation", () => {
    expect(experienceCss).not.toContain("w-heart-pop");
    expect(motionCss).toContain("t-like-pop");
  });

  it("declares the public colour tokens with the values they replace", () => {
    expect(experienceCss).toContain(
      ":root{--w-ink:#242424;--w-muted:#777;--w-line:#eee;--w-fill:#f1f1f1}",
    );
    expect(experienceCss).not.toMatch(/(?<!--w-ink:)#242424/);
  });

  it("no longer hides focus on every field (WCAG 2.4.7)", () => {
    expect(experienceCss).not.toMatch(
      /\.furnish-ui input:focus[^{]*\{[^}]*outline:\s*none/,
    );
    expect(stylesCss).toMatch(
      /\.ds-input:focus\s*\{[^}]*box-shadow:\s*0 0 0 1px var\(--ds-focus\)/,
    );
    // Quiet fields hand their ring to the enclosing control.
    expect(experienceCss).toContain(
      ".w-price-fields label>span:focus-within{box-shadow:0 0 0 1px var(--w-ink)}",
    );
  });

  it("styles the price slider through Base UI's real markup", () => {
    expect(experienceCss).not.toContain("data-base-ui-slider");
    expect(experienceCss).toMatch(
      /\.w-price-slider \[data-index\]\{width:24px;height:24px/,
    );
    expect(experienceCss).toMatch(
      /\.w-price-slider \[data-index\]:has\(:focus-visible\)\{outline:2px solid/,
    );
  });

  it("puts every new micro-interaction in the reduced-motion block", () => {
    const reduced = reducedMotionBlocks(motionCss);
    for (const selector of [
      ".t-reveal",
      ".t-scroll-progress > span",
      ".t-card-skeleton > span",
      ".ds-button",
      ".w-owner-link",
      ".w-filter-trigger",
      ".w-filter-pills button",
      ".w-destinations > button",
      ".w-account-pill",
      ".w-account-card",
      ".w-counter-row button",
      ".w-filter-counter button",
      ".w-property-round-action",
      ".w-segmented button",
      ".w-date-flex button",
      ".w-property-pill",
      ".w-calendar-days > button",
    ]) {
      expect(reduced, selector).toContain(selector);
    }
    expect(reduced).toMatch(/scale:\s*none !important/);
    expect(reduced).toMatch(/\.t-reveal\[data-revealed\]\s*\{\s*opacity:\s*1/);
  });

  it("keeps loaders finite and adds no forbidden effects", () => {
    expect(motionCss).not.toMatch(/animation[^;]*infinite/);
    expect(motionCss).not.toMatch(/magnetic|tilt|shimmer/i);
    expect(motionCss).toMatch(/t-skeleton-pulse 1000ms ease-in-out 1;/);
  });

  it("drives chip pop with a transition so it never plays on mount", () => {
    expect(motionCss).toMatch(/@property --chip-pop/);
    expect(motionCss).toMatch(
      /--chip-pop var\(--motion-normal\) var\(--motion-ease\)/,
    );
    expect(motionCss).not.toMatch(/@keyframes t-chip-pop/);
  });
});

describe("motion primitives render", () => {
  let motion: Motion;
  beforeAll(async () => {
    motion = await import("../components/public-experience/motion");
  });

  it("server-renders Reveal content visible, with no hidden state", () => {
    const html = renderToString(
      React.createElement(motion.Reveal, {
        as: "section",
        index: 2,
        className: "extra",
        children: "Hello",
      }),
    );
    expect(html).toContain("<section");
    expect(html).toContain('class="t-reveal extra"');
    expect(html).toContain("--reveal-index:2");
    expect(html).toContain("Hello");
    expect(html).not.toContain("data-revealed");
  });

  it("renders a card skeleton grid with one status label", () => {
    const html = renderToString(
      React.createElement(motion.CardSkeletonGrid, {
        count: 4,
        label: "Loading sample…",
      }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('<span class="sr-only">Loading sample…</span>');
    expect(html.match(/class="t-card-skeleton"/g)).toHaveLength(4);
    expect(html.match(/class="t-skeleton"/g)).toHaveLength(12);
    expect(html).toContain('aria-hidden="true"');
  });

  it("renders a decorative scroll progress bar", () => {
    const html = renderToString(React.createElement(motion.ScrollProgress));
    expect(html).toBe(
      '<div class="t-scroll-progress" aria-hidden="true"><span></span></div>',
    );
  });

  it("keeps NumberPop's accessible value as the real value", () => {
    const html = renderToString(
      React.createElement(motion.NumberPop, { value: 42 }),
    );
    expect(html).toContain('<span class="t-digit-value">42</span>');
    expect(html).toContain('aria-hidden="true"');
    // The animated copies carry no text, so the value is read once.
    const text = html.replace(/<[^>]+>/g, "");
    expect(text).toBe("42");
    expect(html).toContain('data-digit="4"');
  });
});

describe("shared reveal observer", () => {
  type Callback = (entries: Partial<IntersectionObserverEntry>[]) => void;
  const instances: { callback: Callback; observed: Set<Element> }[] = [];
  let reduced = false;
  let motion: Motion;

  beforeAll(async () => {
    class FakeObserver {
      observed = new Set<Element>();
      constructor(public callback: Callback) {
        instances.push(this);
      }
      observe(element: Element) {
        this.observed.add(element);
      }
      unobserve(element: Element) {
        this.observed.delete(element);
      }
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    vi.stubGlobal("window", {
      innerHeight: 800,
      matchMedia: () => ({ matches: reduced }),
    });
    vi.resetModules();
    motion = await import("../components/public-experience/motion");
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const element = () =>
    ({ dataset: {} as Record<string, string> }) as unknown as HTMLElement;
  const rootBounds = { top: 0, bottom: 800 } as DOMRectReadOnly;
  const report = (target: HTMLElement, isIntersecting: boolean, top: number) =>
    instances[0].callback([
      {
        target,
        isIntersecting,
        rootBounds,
        boundingClientRect: { top, bottom: top + 100 } as DOMRectReadOnly,
      },
    ]);

  it("uses one observer for every element", () => {
    const cleanups = [element(), element(), element()].map(
      motion.observeReveal,
    );
    expect(instances).toHaveLength(1);
    expect(instances[0].observed.size).toBe(3);
    cleanups.forEach((cleanup) => cleanup());
    expect(motion.pendingRevealCount()).toBe(0);
  });

  it("leaves content that starts on screen untouched", () => {
    const onScreen = element();
    motion.observeReveal(onScreen);
    report(onScreen, true, 100);
    expect(onScreen.dataset.revealed).toBeUndefined();
    expect(instances[0].observed.has(onScreen)).toBe(false);
  });

  it("leaves content that starts above the viewport untouched", () => {
    const above = element();
    motion.observeReveal(above);
    report(above, false, -400);
    expect(above.dataset.revealed).toBeUndefined();
    expect(motion.pendingRevealCount()).toBe(0);
  });

  it("hides content below the fold, then reveals it once when it scrolls in", () => {
    const below = element();
    motion.observeReveal(below);
    report(below, false, 1200);
    expect(below.dataset.revealed).toBe("false");
    report(below, false, 900);
    expect(below.dataset.revealed).toBe("false");
    report(below, true, 600);
    expect(below.dataset.revealed).toBe("true");
    expect(instances[0].observed.has(below)).toBe(false);
    expect(motion.pendingRevealCount()).toBe(0);
  });

  it("un-hides a still-pending element when it unmounts", () => {
    const below = element();
    const cleanup = motion.observeReveal(below);
    report(below, false, 1200);
    cleanup();
    expect(below.dataset.revealed).toBeUndefined();
  });

  it("does nothing under reduced motion", () => {
    reduced = true;
    const any = element();
    motion.observeReveal(any);
    expect(instances[0].observed.has(any)).toBe(false);
    expect(any.dataset.revealed).toBeUndefined();
    reduced = false;
  });
});
