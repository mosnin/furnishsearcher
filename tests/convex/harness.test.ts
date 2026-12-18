import { expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { makeT, asUser } from "./setup";

test("convex-test harness runs schema + functions with identity", async () => {
  const t = makeT();
  const { id, client } = await asUser(t, { clerkId: "u1", role: "landlord" });
  expect(id).toBeTruthy();
  const featured = await client.query(api.listings.getFeatured, {});
  expect(Array.isArray(featured)).toBe(true);
});
