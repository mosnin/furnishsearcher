import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "../components/ui-system/public.css"), "utf8");

/** Top-level rule selectors (outside @media) that start with the given class. */
function bareRules(className: string) {
  const outsideMedia = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  const pattern = new RegExp(`(^|[},])\\s*\\.${className}(:[a-z-]+)?\\s*[{,]`, "g");
  return outsideMedia.match(pattern) ?? [];
}

describe("public.css (area F)", () => {
  it("does not redefine Globe's shared .w-icon-button globally", () => {
    // experience.css owns .w-icon-button (navbar, cards, search). A second global rule in
    // public.css compounded the press scale on every icon button in the site.
    expect(bareRules("w-icon-button")).toEqual([]);
  });

  it("drops the area F transitions under prefers-reduced-motion", () => {
    const blocks = css.match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g) ?? [];
    const reduced = blocks.join("\n");
    for (const selector of [".w-outline-button", ".public-faq summary::after", ".w-legal-toc a", ".w-legal-text a"]) {
      expect(reduced).toContain(selector);
    }
    expect(reduced).toMatch(/a\.w-black-button:active\s*\{\s*transform: none;/);
  });
});
