// Build only the Vercel preview. Use the existing application unchanged for
// ordinary builds. Account data is separate from the production backend.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "preview" && process.env.GLOBE_LOCAL_PREVIEW !== "1")
  throw new Error("The sample catalog is only for a preview deployment.");
const overlay = new Map([
  ["app/onboarding/page.tsx", readFileSync("app/onboarding/page.tsx","utf8")
    .replace("disabled={!selectedRole || isLoading}", "disabled={!selectedRole || isLoading || !isAuthenticated}")
    .replace('"/dashboard/landlord/listings/new"', '"/dashboard/landlord"')],
  ["proxy.ts", readFileSync("vercel-preview/proxy.ts","utf8")],
  ["components/auth/use-account.ts", '"use client"; export { useAuthState, useCurrentAccount, signOutTo } from "@/vercel-preview/account";'],
  ["app/account/security/page.tsx", '"use client"; export { default } from "@/vercel-preview/security";'],
  ["app/(auth)/sign-in/page.tsx", readFileSync("app/(auth)/sign-in/page.tsx","utf8").replace("Log in with a code sent to your email.", "Log in to your Globe account.")],

  ["app/providers.tsx",'"use client"; export { ConvexClientProvider } from "@/vercel-preview/provider";'],
  ["app/api/auth/[...all]/route.ts",'export { GET } from "@/vercel-preview/session";'],
  ["components/auth/auth-form.tsx",'"use client"; export { AuthForm, rememberReferral } from "@/vercel-preview/sign-in";'],
]);
const original = new Map();
const env = {...process.env, NEXT_TELEMETRY_DISABLED:"1"};
for (const key of Object.keys(env)) {
  if (key.startsWith("NEXT_PUBLIC_") || key.startsWith("CONVEX_")) delete env[key];
}
if (env.VERCEL_URL) env.NEXT_PUBLIC_SITE_URL="https://"+env.VERCEL_URL;
try {
  for (const [file, contents] of overlay) {
    original.set(file,readFileSync(file));
    writeFileSync(file,contents+"\n");
  }
  const result = spawnSync(process.execPath,["node_modules/next/dist/bin/next","build"],{env,stdio:"inherit"});
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  for (const [file,contents] of original) writeFileSync(file,contents);
}
