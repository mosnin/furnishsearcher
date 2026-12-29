import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const digests = {
  outline: "7014bb59b87e6721a612267a1a4241c4a052c32e1a14ab5c6bfff74ebdb13619",
  picker: "181f5739b0105e59127abaec94c24d6703d2fe9cdae82ba242cf256abbee3a66",
};

// Only this project's preview build may read its licensed source. Never forward
// the Vercel identity to a redirect or an address controlled by a request.
export async function readBuildAsset(name) {
  const env = process.env;
  const token = env.VERCEL_OIDC_TOKEN_FILE
    ? readFileSync(env.VERCEL_OIDC_TOKEN_FILE, "utf8").trim()
    : env.VERCEL_OIDC_TOKEN;
  if (!token) throw new Error("Vercel build identity is unavailable.");
  const response = await fetch("https://greedy-koala-657.convex.site/build/getaway-" + name, {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error("Private build asset unavailable (" + response.status + ").");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== digests[name]) {
    throw new Error("Private build asset failed its integrity check.");
  }
  return bytes;
}

export async function installPicker() {
  const target = "components/snap-cn/picker-commit.tsx";
  if (existsSync(target)) return;
  if (process.env.VERCEL_ENV !== "preview") {
    throw new Error("Install @snapcn/picker-commit with the authorized Snapcn registry.");
  }
  writeFileSync(target, await readBuildAsset("picker"), { mode: 0o600 });
}
