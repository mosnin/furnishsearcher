#!/usr/bin/env node
// Offline replacement for `npx convex codegen` for convex/_generated/api.d.ts.
// `convex dev` / `convex deploy` overwrite this file with the official output.
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(process.cwd(), "convex");
const modules = [];
(function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (name === "_generated" || name.startsWith(".")) continue;
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.ts$/.test(name) && !name.endsWith(".d.ts") && !/\.test\.ts$/.test(name) && !/^(schema|auth\.config|convex\.config)\.ts$/.test(name)) {
      modules.push(relative(root, full).replace(/\.ts$/, "").split("\\").join("/"));
    }
  }
})(root);

const ident = (m) => m.replace(/[^a-zA-Z0-9]/g, "_");
const out = `/* eslint-disable */
/**
 * Generated \`api\` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run \`npx convex dev\` (or \`node scripts/gen-convex-api.mjs\` offline).
 * @module
 */

import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
${modules.map((m) => `import type * as ${ident(m)} from "../${m}.js";`).join("\n")}

/**
 * A utility for referencing Convex functions in your app's API.
 *
 * Usage:
 * \`\`\`js
 * const myFunctionReference = api.myModule.myFunction;
 * \`\`\`
 */
declare const fullApi: ApiFromModules<{
${modules.map((m) => `  ${JSON.stringify(m)}: typeof ${ident(m)};`).join("\n")}
}>;
export type Mounts = typeof fullApi;
declare const fullApiWithMounts: typeof fullApi;
export declare const api: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApiWithMounts,
  FunctionReference<any, "internal">
>;
`;
writeFileSync(join(root, "_generated", "api.d.ts"), out);
console.log(`api.d.ts: ${modules.length} modules`);
