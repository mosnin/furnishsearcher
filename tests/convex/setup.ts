/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import schema from "../../convex/schema";

export const modules = import.meta.glob("../../convex/**/*.*s");

export function makeT() {
  return convexTest(schema, modules);
}

/** Insert a user row directly and return a client acting as that user. */
export async function asUser(
  t: ReturnType<typeof makeT>,
  opts: { clerkId: string; email?: string; name?: string; role?: "tenant" | "landlord" | "admin" }
) {
  const id = await t.run((ctx) =>
    ctx.db.insert("users", {
      clerkId: opts.clerkId,
      email: opts.email ?? `${opts.clerkId}@test.dev`,
      name: opts.name ?? opts.clerkId,
      role: opts.role ?? "tenant",
      createdAt: Date.now(),
    })
  );
  const client = t.withIdentity({ subject: opts.clerkId, email: opts.email ?? `${opts.clerkId}@test.dev`, name: opts.name ?? opts.clerkId });
  return { id, client };
}
