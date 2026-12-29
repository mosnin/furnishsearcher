// Keep the demo catalog and integrations isolated from regular production builds.
// The same Better Auth routes, session and Convex provider run on both targets.
import "../scripts/getaway-icons.mjs";
import { spawnSync } from "node:child_process";

import { installPicker } from "../scripts/getaway-build-assets.mjs";

await installPicker();
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
if (env.VERCEL_ENV === "preview" || env.GETAWAY_LOCAL_PREVIEW === "1") {
  const local = env.VERCEL_ENV !== "preview";
  env.NEXT_PUBLIC_GLOBE_PREVIEW = "1";
  env.NEXT_PUBLIC_CONVEX_URL = local ? env.NEXT_PUBLIC_CONVEX_URL : "https://greedy-koala-657.convex.cloud";
  env.NEXT_PUBLIC_CONVEX_SITE_URL = local ? env.NEXT_PUBLIC_CONVEX_SITE_URL : "https://greedy-koala-657.convex.site";
  if (!local) env.NEXT_PUBLIC_SITE_URL = "https://" + (env.VERCEL_BRANCH_URL || env.VERCEL_URL);
  delete env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED;
  delete env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
}
const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], { env, stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
