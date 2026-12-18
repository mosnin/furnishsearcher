import fs from "node:fs";
import path from "node:path";
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { isUserError, userError } from "../convex/lib/errors";
import { NOT_AVAILABLE } from "../convex/lib/stubs";
import { errorMessage } from "../lib/errors";
import { normalizeSearch } from "../lib/search";

const modules = import.meta.glob("../convex/**/*.ts");
const root = path.resolve(__dirname, "..");

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to fail");
}

describe("userError round trip (04 H1)", () => {
  it("keeps a mutation's message as ConvexError data", async () => {
    const t = convexTest(schema, modules);
    const error = await rejection(
      t.mutation(api.notifications.markAllRead, {}),
    );
    expect(error).toBeInstanceOf(ConvexError);
    expect((error as ConvexError<string>).data).toBe(NOT_AVAILABLE);
    expect(errorMessage(error, "fallback")).toBe(NOT_AVAILABLE);
  });

  it("keeps an auth guard's message as ConvexError data", async () => {
    const t = convexTest(schema, modules);
    const error = await rejection(
      t.query(api.admin.overview, {}),
    );
    expect(isUserError(error)).toBe(true);
    expect(errorMessage(error, "fallback")).toBe("Please sign in to continue.");
  });

  it("keeps an action's message as ConvexError data", async () => {
    const t = convexTest(schema, modules);
    const error = await rejection(
      t.action(api.waitlist.join, { email: "person@example.test" }),
    );
    expect(isUserError(error)).toBe(true);
    expect(errorMessage(error, "fallback")).toBe(NOT_AVAILABLE);
  });

  it("makes shared lib validation a ConvexError too", () => {
    // lib/search.ts runs both in the browser and in Convex functions.
    let local: unknown;
    try {
      normalizeSearch({ minPrice: 900, maxPrice: 100 });
    } catch (error) {
      local = error;
    }
    expect(local).toBeInstanceOf(Error);
    expect(isUserError(local)).toBe(true);
    expect(errorMessage(local, "fallback")).toBe(
      "Minimum rent cannot exceed maximum rent.",
    );
  });

  it("leaves internal invariants as plain Error", async () => {
    const t = convexTest(schema, modules);
    const error = await rejection(
      t.mutation(internal.billingWebhook.process, { payload: "null" }),
    );
    expect(error).toBeInstanceOf(Error);
    expect(isUserError(error)).toBe(false);
  });
});

describe("errorMessage", () => {
  it("reads ConvexError data the way the browser client delivers it", () => {
    // The client builds ConvexError(errorMessage) and then assigns data.
    const wire = new ConvexError(
      "[CONVEX M(inquiries:create)] [Request ID: abc] Server Error\nUncaught ConvexError: These dates are unavailable.",
    ) as ConvexError<string>;
    wire.data = "These dates are unavailable.";
    expect(errorMessage(wire, "fallback")).toBe("These dates are unavailable.");
  });

  it("reads a message field from object data", () => {
    expect(
      errorMessage(new ConvexError({ code: "X", message: "Readable." }), "f"),
    ).toBe("Readable.");
    expect(errorMessage(new ConvexError({ code: "X" }), "fallback")).toBe(
      "fallback",
    );
    expect(errorMessage(new ConvexError(""), "fallback")).toBe("fallback");
  });

  it("hides redacted and development server errors", () => {
    expect(
      errorMessage(
        new Error("[CONVEX M(inquiries:create)] [Request ID: abc] Server Error"),
        "Could not save.",
      ),
    ).toBe("Could not save.");
    expect(
      errorMessage(
        new Error(
          "[CONVEX A(media:createVideoUpload)] [Request ID: abc] Server Error\nUncaught Error: Invalid app URL\n    at handler",
        ),
        "Could not save.",
      ),
    ).toBe("Could not save.");
    expect(errorMessage(new Error("Server Error"), "Could not save.")).toBe(
      "Could not save.",
    );
  });

  it("shows a plain client-side error and falls back otherwise", () => {
    expect(errorMessage(new Error("Choose both stay dates."), "f")).toBe(
      "Choose both stay dates.",
    );
    expect(errorMessage(userError("Local check."), "f")).toBe("Local check.");
    expect(errorMessage(new Error(""), "fallback")).toBe("fallback");
    expect(errorMessage("boom", "fallback")).toBe("fallback");
    expect(errorMessage(undefined, "fallback")).toBe("fallback");
  });
});

// Static gate: every remaining `throw new Error(` in convex/** and in shared lib/
// files that Convex imports is on the documented internal list in docs/errors.md.
function throwSites(file: string) {
  const src = fs.readFileSync(file, "utf8");
  const sites: string[] = [];
  const re = /throw new Error\(\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) sites.push(src.slice(m.index + m[0].length, m.index + m[0].length + 120));
  return sites;
}

function walk(dir: string, out: string[] = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "_generated") walk(p, out);
    } else if (p.endsWith(".ts") && !p.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

function sharedLibFiles(convexFiles: string[]) {
  const shared = new Set<string>();
  for (const file of convexFiles) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/from "((?:\.\.\/)+lib\/[\w/-]+)"/g)) {
      const target = path.resolve(path.dirname(file), m[1]) + ".ts";
      if (target.startsWith(path.join(root, "lib") + path.sep) && fs.existsSync(target))
        shared.add(target);
    }
  }
  return [...shared];
}

describe("internal invariants are documented", () => {
  const doc = fs.readFileSync(path.join(root, "docs/errors.md"), "utf8");
  const listed = doc.slice(doc.indexOf("## Internal invariants"));
  const wholeFiles = [...listed.matchAll(/^- `([^`]+)` \(/gm)].map((m) => m[1]);
  const singles = [...listed.matchAll(/^- `([^`]+)`: "([^"]+)"/gm)].map((m) => ({
    file: m[1],
    prefix: m[2],
  }));

  it("lists every plain Error throw", () => {
    const convexFiles = walk(path.join(root, "convex"));
    const files = [...convexFiles, ...sharedLibFiles(convexFiles)];
    const undocumented: string[] = [];
    let internal = 0;
    for (const file of files) {
      const rel = path.relative(root, file).split(path.sep).join("/");
      for (const site of throwSites(file)) {
        internal++;
        if (wholeFiles.includes(rel)) continue;
        const text = site.replace(/^["`]/, "");
        if (singles.some((s) => s.file === rel && text.startsWith(s.prefix))) continue;
        undocumented.push(`${rel}: ${site.split("\n")[0]}`);
      }
    }
    expect(undocumented).toEqual([]);
    expect(internal).toBeGreaterThan(0);
  });

  it("has no stale entries", () => {
    for (const file of wholeFiles)
      expect(throwSites(path.join(root, file)).length, file).toBeGreaterThan(0);
    for (const { file, prefix } of singles)
      expect(
        throwSites(path.join(root, file)).some((site) =>
          site.replace(/^["`]/, "").startsWith(prefix),
        ),
        `${file}: ${prefix}`,
      ).toBe(true);
  });
});
