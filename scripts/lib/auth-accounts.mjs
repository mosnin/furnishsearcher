// Local-only Better Auth accounts for preview and fixture scripts (02 section 5.6).
// Signs in with a real email code: the local backend captures the code in
// `devAuthCodes` (AUTH_DEV_CODE_CAPTURE=1, no RESEND_API_KEY, loopback site URL),
// and these helpers read it with the local admin key. Nothing here works against a
// cloud deployment: the capture refuses unless every local guard holds.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

/** The anonymous local deployment selected in .env.local. */
export function localDeployment() {
  const selector = readFileSync(".env.local", "utf8");
  assert(
    /^CONVEX_DEPLOYMENT=anonymous:/m.test(selector),
    "Requires the anonymous local Convex deployment",
  );
  const config = JSON.parse(
    readFileSync(".convex/local/default/config.json", "utf8"),
  );
  const url = selector
    .match(/^NEXT_PUBLIC_CONVEX_URL=(.+)$/m)?.[1]
    .trim()
    .replace(/^"|"$/g, "");
  assert.equal(url, `http://127.0.0.1:${config.ports.cloud}`);
  return {
    config,
    url,
    siteUrl: `http://127.0.0.1:${config.ports.site}`,
    adminKey: config.adminKey,
  };
}

/** Checks the local backend's auth settings and returns its SITE_URL. */
export async function assertLocalAuth(deployment) {
  const admin = new ConvexHttpClient(deployment.url, { logger: false });
  admin.setAdminAuth(deployment.adminKey);
  const rows = await admin.query(
    makeFunctionReference("_system/cli/queryEnvironmentVariables"),
    {},
  );
  const env = Object.fromEntries(rows.map((row) => [row.name, row.value]));
  assert(!env.RESEND_API_KEY, "Local email delivery must be disabled");
  assert.equal(
    env.AUTH_DEV_CODE_CAPTURE,
    "1",
    "Run: npx convex env set AUTH_DEV_CODE_CAPTURE 1",
  );
  assert(env.BETTER_AUTH_SECRET, "Run: npx convex env set BETTER_AUTH_SECRET <random>");
  assert(env.SITE_URL, "Run: npx convex env set SITE_URL http://localhost:3006");
  return { admin, siteOrigin: env.SITE_URL };
}

const reservedEmail = (email) =>
  /^globe-preview-[a-z0-9-]+@example\.test$/.test(email);

/**
 * Signs in (creating the account on first use) with an email code and returns the
 * session cookie and a Convex JWT for it.
 */
export async function signInByCode(deployment, { admin, siteOrigin }, email) {
  assert(reservedEmail(email), "Only reserved globe-preview-*@example.test accounts");
  const post = (path, body) =>
    fetch(`${deployment.siteUrl}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: siteOrigin },
      body: JSON.stringify(body),
    });
  const sent = await post("/email-otp/send-verification-otp", {
    email,
    type: "sign-in",
  });
  assert(sent.ok, `Could not request a code (${sent.status})`);
  const captured = await admin.query(
    makeFunctionReference("authDevCodes:latest"),
    { email },
  );
  assert(captured?.code, "No captured code; check AUTH_DEV_CODE_CAPTURE");
  const signedIn = await post("/sign-in/email-otp", { email, otp: captured.code });
  assert(signedIn.ok, `Sign-in failed (${signedIn.status})`);
  const cookie = signedIn.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  const token = await fetch(`${deployment.siteUrl}/api/auth/convex/token`, {
    headers: { cookie, origin: siteOrigin },
  }).then((r) => r.json());
  assert(token?.token, "No Convex token for the session");
  return { cookie, setCookie: signedIn.headers.getSetCookie(), jwt: token.token };
}

/** A Convex client acting as the reserved account; sets up its app row. */
export async function accountClient(deployment, auth, email) {
  const { jwt } = await signInByCode(deployment, auth, email);
  const client = new ConvexHttpClient(deployment.url, { logger: false });
  client.setAuth(jwt);
  const call = (type, name, args = {}) =>
    client[type](makeFunctionReference(name), args);
  const setup = await call("mutation", "users:ensureCurrent", {});
  assert.notEqual(setup.status, "link_review", "Reserved account is in link review");
  return { client, call, user: setup.user, status: setup.status };
}
