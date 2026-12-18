import fs from "node:fs";
import path from "node:path";
import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { isUserError, userError, userErrorText } from "../convex/lib/errors";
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
    // Area D replaced the stub this used; marking another account's
    // notification is a real user error from a mutation.
    const id = await t.run(async (ctx) => {
      const user = (authUserId: string) =>
        ctx.db.insert("users", {
          authUserId,
          role: "tenant",
          name: authUserId,
          email: `${authUserId}@example.test`,
          createdAt: 0,
        });
      await user("member");
      return ctx.db.insert("notifications", {
        userId: await user("other"),
        kind: "message",
        title: "Hello",
        read: false,
        createdAt: 0,
      });
    });
    const gone = "This notification is no longer available.";
    const error = await rejection(
      t
        .withIdentity({ subject: "member" })
        .mutation(api.notifications.markRead, { id }),
    );
    expect(error).toBeInstanceOf(ConvexError);
    expect((error as ConvexError<string>).data).toBe(gone);
    expect(errorMessage(error, "fallback")).toBe(gone);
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
      t.action(api.waitlist.join, { email: "not an email" }),
    );
    expect(isUserError(error)).toBe(true);
    expect(errorMessage(error, "fallback")).toBe("Enter a valid email address.");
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

describe("userErrorText (HTTP actions)", () => {
  it("answers with user error data and hides everything else", () => {
    expect(userErrorText(userError("Refresh and try again."), "f")).toBe(
      "Refresh and try again.",
    );
    // The runtime's rethrow from ctx.runMutation frames `message`; data stays clean.
    const nested = new ConvexError("Uncaught ConvexError: Photo is stale.") as ConvexError<string>;
    nested.data = "Photo is stale.";
    expect(userErrorText(nested, "f")).toBe("Photo is stale.");
    expect(
      userErrorText(new Error("This storage object already belongs to another upload."), "fallback"),
    ).toBe("fallback");
    expect(userErrorText(new ConvexError({ code: "X" }), "fallback")).toBe("fallback");
    expect(userErrorText(userError("  "), "fallback")).toBe("fallback");
    expect(userErrorText(undefined, "fallback")).toBe("fallback");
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

// Shared lib/ files that Convex imports, followed through their own relative
// imports (lib/calendar/links.ts reaches Convex only through ./errors, for example).
function sharedLibFiles(convexFiles: string[]) {
  const libRoot = path.join(root, "lib") + path.sep;
  const shared = new Set<string>();
  const queue = [...convexFiles];
  const seen = new Set<string>();
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/from "(\.{1,2}\/[\w./-]+)"/g)) {
      const target = path.resolve(path.dirname(file), m[1]) + ".ts";
      if (!fs.existsSync(target)) continue;
      if (target.startsWith(libRoot)) shared.add(target);
      queue.push(target);
    }
  }
  return [...shared];
}

// Custom error classes declared in these files that extend plain `Error`. A
// throw of one of them is a plain Error throw as far as Convex is concerned
// (production redacts it), so the gate treats it like `throw new Error(`.
function plainErrorClasses(files: string[]) {
  const names = new Set<string>();
  for (const file of files)
    for (const m of fs.readFileSync(file, "utf8").matchAll(/class (\w+) extends Error\b/g))
      names.add(m[1]);
  return names;
}

function customThrowSites(file: string, classes: Set<string>) {
  const src = fs.readFileSync(file, "utf8");
  return [...src.matchAll(/throw new (\w+)\(/g)]
    .map((m) => m[1])
    .filter((name) => classes.has(name));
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

  it("has no user-facing throw through a custom plain Error subclass", () => {
    const convexFiles = walk(path.join(root, "convex"));
    const files = [...convexFiles, ...sharedLibFiles(convexFiles)];
    const classes = plainErrorClasses(files);
    const sites = files.flatMap((file) =>
      customThrowSites(file, classes).map(
        (name) => `${path.relative(root, file)}: ${name}`,
      ),
    );
    expect(sites).toEqual([]);
  });

  it("never puts a document id into a user error", () => {
    // "Listing k57… not found" told people nothing and echoed internal ids.
    const convexFiles = walk(path.join(root, "convex"));
    const sites = [...convexFiles, ...sharedLibFiles(convexFiles)].flatMap((file) =>
      [...fs.readFileSync(file, "utf8").matchAll(/userError\(\s*`[^`]*\$\{[^}]*\b(?:id|\w+Id)\}/g)].map(
        (m) => `${path.relative(root, file)}: ${m[0]}`,
      ),
    );
    expect(sites).toEqual([]);
  });

  it("follows shared lib imports transitively", () => {
    const files = sharedLibFiles(walk(path.join(root, "convex"))).map((file) =>
      path.relative(root, file).split(path.sep).join("/"),
    );
    expect(files).toContain("lib/calendar/errors.ts");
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
