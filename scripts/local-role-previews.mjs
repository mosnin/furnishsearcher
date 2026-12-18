// Reserved local traveler and platform-admin preview accounts (loopback backend only).
// Accounts sign in with real email codes captured locally (scripts/lib/auth-accounts.mjs).
// The admin role is granted only through adminAccounts:update by the existing local
// staff admin, the same path an operator uses; sign-in never creates an admin.
import assert from "node:assert/strict";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import {
  accountClient,
  assertLocalAuth,
  localDeployment,
} from "./lib/auth-accounts.mjs";

const deployment = localDeployment();
const auth = await assertLocalAuth(deployment);
const staff = new ConvexHttpClient(deployment.url, { logger: false });
staff.setAdminAuth(deployment.adminKey, {
  subject: "qa-publication-staff",
  issuer: "https://qa.furnishsearcher.invalid",
});
assert.equal(
  (await staff.query(makeFunctionReference("users:current"), {}))?.role,
  "admin",
  "The local staff admin fixture (scripts/local-publication-fixtures.mjs) is required",
);
for (const [role, name] of [
  ["tenant", "Local preview traveler"],
  ["admin", "Local preview platform admin"],
]) {
  const email = `globe-preview-${role}@example.test`;
  const account = await accountClient(deployment, auth, email);
  let native = account.user;
  if (account.status === "pending_type") {
    if (role === "admin")
      await staff.mutation(makeFunctionReference("adminAccounts:update"), {
        userId: native._id,
        name,
        role: "admin",
      });
    else
      await account.call("mutation", "users:updateRole", {
        userId: native._id,
        role: "tenant",
      });
  }
  native = await account.call("query", "users:current");
  assert.equal(native.role, role);
  if (role === "tenant") {
    const searches = await account.call("query", "savedSearches:getByUser", {
      userId: native._id,
    });
    if (!searches.some((row) => row.name === "[Local preview] Austin work stay"))
      await account.call("mutation", "savedSearches:save", {
        userId: native._id,
        name: "[Local preview] Austin work stay",
        city: "Austin",
        state: "TX",
        maxPrice: 2200,
        amenities: ["WiFi"],
        emailAlerts: false,
      });
  }
  if (role === "admin") {
    const result = await account.call("query", "adminAccounts:list", {
      paginationOpts: { cursor: null, numItems: 20 },
    });
    assert(result.page.length <= 20);
  }
  console.log(JSON.stringify({ role, email, localOnly: true }));
}
console.log(
  "Reserved development identities are available. Platform roles exist only in the loopback database; no cloud roles, billing or identity approvals were granted.",
);
