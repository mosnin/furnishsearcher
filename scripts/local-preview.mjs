import assert from "node:assert/strict";
import { openSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve, dirname } from "node:path";
import { spawn } from "node:child_process";
import {
  accountClient,
  assertLocalAuth,
  localDeployment,
} from "./lib/auth-accounts.mjs";

process.env.PATH = `${dirname(process.execPath)}:${process.env.PATH ?? ""}`;

// Explicitly opt in per process; never persist a login shortcut in shared env files.
const deployment = localDeployment();
const { config, url } = deployment;
const email = "globe-preview-owner@example.test";

const backendReady = async () => {
  try {
    return (await fetch(`${url}/version`)).ok;
  } catch {
    return false;
  }
};
let backend;
if (!(await backendReady())) {
  const binary = resolve(
    homedir(),
    ".cache/convex/binaries",
    config.backendVersion,
    "convex-local-backend",
  );
  const log = openSync("../local-preview-backend.log", "a", 0o600);
  backend = spawn(
    binary,
    [
      "--interface",
      "127.0.0.1",
      "--port",
      String(config.ports.cloud),
      "--site-proxy-port",
      String(config.ports.site),
      "--instance-name",
      config.deploymentName,
      "--instance-secret",
      config.instanceSecret,
      "--local-storage",
      resolve(".convex/local/default/convex_local_storage"),
      resolve(".convex/local/default/convex_local_backend.sqlite3"),
    ],
    { stdio: ["ignore", log, log] },
  );
  backend.on("error", () =>
    console.error(
      "Local Convex failed to start; inspect local-preview-backend.log.",
    ),
  );
  for (let n = 0; n < 100 && !(await backendReady()); n++)
    await new Promise((r) => setTimeout(r, 200));
  assert(await backendReady(), "Local Convex did not start");
}

const auth = await assertLocalAuth(deployment);
const owner = await accountClient(deployment, auth, email);
const call = owner.call;
let localUser = owner.user;
if (owner.status === "pending_type")
  localUser = await call("mutation", "users:updateRole", {
    userId: localUser._id,
    role: "landlord",
  });
assert.equal(localUser.role, "landlord");
const existing = await call("query", "listings:getByLandlord", {
  landlordId: localUser._id,
});
for (const [title, city, state, price] of [
  ["[Local preview] Austin monthly apartment", "Austin", "TX", 1800],
  ["[Local preview] Denver furnished studio", "Denver", "CO", 2100],
]) {
  if (existing.some((row) => row.title === title)) continue;
  await call("mutation", "listings:create", {
    landlordId: localUser._id,
    title,
    city,
    state,
    price,
    description:
      "Synthetic local preview rental. Not a real property or public listing.",
    address: "LOCAL PREVIEW ONLY",
    zip: city === "Austin" ? "78701" : "80201",
    bedrooms: 1,
    bathrooms: 1,
    propertyType: "Apartment",
    amenities: ["WiFi"],
    photos: [],
    petFriendly: false,
    parkingIncluded: false,
    utilitiesIncluded: true,
    availableFrom: Math.floor(Date.now() / 86400000) * 86400000,
    minStay: 1,
  });
}
console.log(
  "Local Convex ready; two private preview rentals available. No publication or paid/identity grants added.",
);
const port = "3006";
const origin = `http://localhost:${port}`;
assert.equal(auth.siteOrigin, origin, `Run: npx convex env set SITE_URL ${origin}`);
// Read by /api/local-preview; gitignored. Holds only the reserved email address.
const accountFile = ".auth/.tmp/preview.json";
mkdirSync(".auth/.tmp", { recursive: true, mode: 0o700 });
writeFileSync(accountFile, JSON.stringify({ email }), { mode: 0o600 });
const next = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "--hostname",
    "localhost",
    "--port",
    port,
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      LOCAL_PREVIEW_ENABLED: "1",
      LOCAL_PREVIEW_ORIGIN: origin,
      LOCAL_PREVIEW_ACCOUNT_FILE: accountFile,
      NEXT_PUBLIC_CONVEX_URL: url,
      NEXT_PUBLIC_CONVEX_SITE_URL: deployment.siteUrl,
    },
  },
);
console.log(`Open ${origin}/local-preview`);
const stop = () => {
  next.kill("SIGTERM");
  backend?.kill("SIGTERM");
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", (code) => {
  backend?.kill("SIGTERM");
  process.exitCode = code ?? 0;
});
