// Build only the Vercel preview. Use the existing application unchanged for
// ordinary builds. Account data is separate from the production backend.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

if (
  process.env.VERCEL_ENV !== "preview" &&
  process.env.GLOBE_LOCAL_PREVIEW !== "1"
)
  throw new Error("The sample catalog is only for a preview deployment.");
// Only the preview uses Clerk and the sample photo host. Leave the enforced
// clickjacking policy and all production header configuration intact.
const extraSources = `
  directives["script-src"].push(issuer, "https://cdn.protect.clerk.com", "https://*.client.protect.clerk.com");
  directives["connect-src"].push(issuer,"https://*.client.protect.clerk.com:*");
  directives["img-src"].push("https://images.pexels.com","https://img.clerk.com");
`;
const overlay = new Map([
  [
    "lib/auth-client.ts",
    readFileSync("lib/auth-client.ts", "utf8").replace(
      /  const result = await authClient.convex.token\(\);[\s\S]*?return result.data\?\.token \?\? null;/,
      '  const session = (window as Window & { Clerk?: { session?: { getToken: (options: {template: string}) => Promise<string | null> } } }).Clerk?.session; return session?.getToken({template: "convex"}) ?? null;',
    ),
  ],
  [
    "lib/security-headers.ts",
    'import { issuer } from "../vercel-preview/identity";\n' +
      readFileSync("lib/security-headers.ts", "utf8").replace(
        "  return Object.entries(directives)",
        extraSources + "  return Object.entries(directives)",
      ),
  ],
  [
    "app/onboarding/page.tsx",
    readFileSync("app/onboarding/page.tsx", "utf8")
      .replace(
        "disabled={!selectedRole || isLoading}",
        "disabled={!selectedRole || isLoading || !isAuthenticated}",
      )
      .replace('"/dashboard/landlord/listings/new"', '"/dashboard/landlord"'),
  ],
  [
    "components/public-experience/save-rental-button.tsx",
    readFileSync("components/public-experience/save-rental-button.tsx", "utf8")
      .replace("authUserId: userId", "authUserId: userId, isLoaded")
      .replace(
        "disabled={busy||",
        "disabled={!isLoaded||(!!userId&&!me)||busy||",
      ),
  ],
  ["proxy.ts", readFileSync("vercel-preview/proxy.ts", "utf8")],
  [
    "components/auth/use-account.ts",
    '"use client"; export { useAuthState, useCurrentAccount, signOutTo } from "@/vercel-preview/account";',
  ],
  [
    "app/account/security/page.tsx",
    '"use client"; export { default } from "@/vercel-preview/security";',
  ],
  [
    "app/(auth)/sign-in/page.tsx",
    readFileSync("app/(auth)/sign-in/page.tsx", "utf8").replace(
      "Log in with a code sent to your email.",
      "Log in to your Globe account.",
    ),
  ],

  [
    "app/providers.tsx",
    '"use client"; export { ConvexClientProvider } from "@/vercel-preview/provider";',
  ],
  [
    "app/api/auth/[...all]/route.ts",
    'export { GET } from "@/vercel-preview/session";',
  ],
  [
    "components/auth/auth-form.tsx",
    '"use client"; export { AuthForm, rememberReferral } from "@/vercel-preview/sign-in";',
  ],
]);
const original = new Map();
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
for (const key of Object.keys(env)) {
  if (key.startsWith("NEXT_PUBLIC_") || key.startsWith("CONVEX_"))
    delete env[key];
}
env.NEXT_PUBLIC_GLOBE_PREVIEW = "1";
env.NEXT_PUBLIC_CONVEX_URL = "https://greedy-koala-657.convex.cloud";
env.NEXT_PUBLIC_CONVEX_SITE_URL = "https://greedy-koala-657.convex.site";
if (env.VERCEL_URL) env.NEXT_PUBLIC_SITE_URL = "https://" + env.VERCEL_URL;
try {
  for (const [file, contents] of overlay) {
    original.set(file, readFileSync(file));
    writeFileSync(file, contents + "\n");
  }
  const result = spawnSync(
    process.execPath,
    ["node_modules/next/dist/bin/next", "build"],
    { env, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  for (const [file, contents] of original) writeFileSync(file, contents);
}
