import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

function sources(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory())
      return name === "(qa)" ? [] : sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/**
 * Components that call useSearchParams without their own boundary, and the file
 * that wraps every mount of them in <Suspense>.
 */
const WRAPPED_BY_CALLER: Record<string, string> = {
  "components/public-experience/search-pill.tsx": "components/navbar.tsx",
};

describe("static rendering", () => {
  it("does not force the whole app to render per request", () => {
    expect(read("app/layout.tsx")).not.toMatch(/export const dynamic\b/);
  });

  it("keeps every useSearchParams caller behind a Suspense boundary", () => {
    const callers = [...sources("app"), ...sources("components")]
      .map((path) => relative(root, join(root, path)))
      .filter((path) => read(path).includes("useSearchParams()"));
    expect(callers.length).toBeGreaterThan(0);
    for (const path of callers) {
      const wrapper = WRAPPED_BY_CALLER[path];
      if (wrapper) expect(read(wrapper), wrapper).toMatch(/<Suspense[\s\S]*<SearchPill/);
      else expect(read(path), path).toContain("<Suspense");
    }
  });
});
