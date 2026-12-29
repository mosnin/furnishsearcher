// Keep paid artwork out of the public repository. Only Getaway's private build
// and a developer's licensed CLI export contain the requested glass variant.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const root = "components/icons";
const ids = new Set(Array.from(
  readFileSync(root + "/index.ts", "utf8").matchAll(/from "\.\/private\/([a-z0-9-]+)"/g),
  m => m[1],
));
const file = ".getaway-glass.json.gz";
const env = process.env;
const install = process.argv.includes("--install");
let packed;
if (process.argv.includes("--refresh") || (env.JIGGICONS_LICENSE_KEY && !existsSync(file))) {
  const cli = spawnSync(process.execPath, [
    "node_modules/jiggicons/bin/jiggicons.js", "add", ...ids, "--format", "js", "--variants", "glass",
    "--dir", ".jiggicons", "--overwrite",
  ], { stdio: "inherit" });
  if (cli.status !== 0) throw new Error("The Jiggicons CLI did not finish.");
  const data = {};
  for (const id of Array.from(ids).sort()) {
    data[id] = (await import(pathToFileURL(resolve(".jiggicons", id + ".js")).href)).default;
  }
  packed = gzipSync(JSON.stringify(data), { level: 9 });
  writeFileSync(file, packed, { mode: 0o600 });
} else if (existsSync(file)) {
  packed = readFileSync(file);
} else if (install) {
  // Vercel obtains its copy at build time. npm ci needs no credentials.
  process.exit(0);
} else if (env.VERCEL_ENV === "preview") {
  const token = env.VERCEL_OIDC_TOKEN_FILE
    ? readFileSync(env.VERCEL_OIDC_TOKEN_FILE, "utf8").trim()
    : env.VERCEL_OIDC_TOKEN;
  if (!token) throw new Error("Vercel build identity is unavailable.");
  const response = await fetch("https://greedy-koala-657.convex.site/build/getaway-glass", {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("Private glass build asset unavailable (" + response.status + ").");
  packed = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(packed).digest("hex") !== "b90f3f8287bc11d78580ec0ba08a7caeb6aa8aa1ad368a678389a85f9a1a99a4") {
    throw new Error("Getaway glass asset failed its integrity check.");
  }
} else {
  throw new Error("Log in with the Jiggicons CLI and run npm run icons to install the licensed set.");
}
const icons = JSON.parse(gunzipSync(packed, { maxOutputLength: 2097152 }).toString());
mkdirSync(root + "/private", { recursive: true });
for (const id of ids) {
  const icon = icons[id];
  if (icon?.id !== id || !icon?.svg?.glass?.markup || Object.keys(icon.svg).length !== 1) {
    throw new Error("Expected the official glass variant for " + id);
  }
  const output = root + "/private/" + id + ".tsx";
  const source = '"use client";\nimport { glass } from "../glass";\nexport default glass(' + JSON.stringify(icon) + ');\n';
  if (!existsSync(output) || readFileSync(output, "utf8") !== source) writeFileSync(output, source, { mode: 0o600 });
}
console.log("Prepared " + ids.size + " licensed Jiggicons for Getaway.");
