/** Readiness only: never writes configuration or prints environment values. See docs/auth.md. */
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";

const readEnv = (path) => existsSync(path)
  ? Object.fromEntries(readFileSync(path, "utf8").split(/\r?\n/).filter(line => line && !line.trimStart().startsWith("#") && line.includes("=")).map(line => { const i = line.indexOf("="); return [line.slice(0,i).trim(), line.slice(i+1).trim()]; }))
  : {};
const env = {...readEnv(".env"), ...readEnv(".env.local"), ...process.env};
const backend = spawnSync(process.execPath,["node_modules/convex/bin/main.js","env","list"], {encoding:"utf8", env});
const configured = new Set((backend.stdout ?? "").split(/\r?\n/).map(line => line.split("=",1)[0].trim()).filter(key => /^[A-Z][A-Z0-9_]+$/.test(key)));
const required = ["BETTER_AUTH_SECRET","SITE_URL","AUTH_EMAIL_MODE","AUTH_CONTACT_MODE"];
const production = ["RESEND_API_KEY","AUTH_PROXY_SECRET"];
const optional = ["JWKS","AUTH_EMAIL_FROM","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","TURNSTILE_SECRET_KEY"];
const report = {
  mode: "readiness only",
  deploymentKind: env.CONVEX_DEPLOYMENT?.startsWith("anonymous:") ? "anonymous local" : env.CONVEX_DEPLOYMENT ? "configured deployment" : "not configured",
  packages: {betterAuth:existsSync("node_modules/better-auth/package.json"),convexBetterAuth:existsSync("node_modules/@convex-dev/better-auth/package.json")},
  backendInspectionSucceeded:backend.status === 0,
  missingRequiredNames:required.filter(key=>!configured.has(key)),
  missingProductionNames:production.filter(key=>!configured.has(key)),
  configuredOptionalNames:optional.filter(key=>configured.has(key)),
  // The Next server needs the same AUTH_PROXY_SECRET as Convex (docs/auth.md, rate limiting).
  nextProxySecretSet:Boolean(env.AUTH_PROXY_SECRET),
  googleHalfConfigured:configured.has("GOOGLE_CLIENT_ID") !== configured.has("GOOGLE_CLIENT_SECRET"),
};
console.log(JSON.stringify(report,null,2));
process.exitCode = backend.status === 0 && report.packages.betterAuth && report.packages.convexBetterAuth && report.missingRequiredNames.length === 0 && !report.googleHalfConfigured ? 0 : 1;
