import betterAuthTest from "@convex-dev/better-auth/test";
import type { TestConvex } from "convex-test";
import type schema from "../../convex/schema";

type T = TestConvex<typeof schema>;
type Component = ReturnType<typeof betterAuthTest.register>;

const registered = new WeakMap<object, Component>();

/** Registers the Better Auth component on a convex-test instance (idempotent). */
export function registerAuth(t: T): Component {
  let component = registered.get(t);
  if (!component) {
    component = betterAuthTest.register(t as never, "betterAuth");
    registered.set(t, component);
  }
  return component;
}

export type AuthUserInput = {
  email: string;
  emailVerified?: boolean;
  name?: string;
  image?: string;
  phoneNumber?: string;
  phoneNumberVerified?: boolean;
};

/**
 * Creates a Better Auth component user and a live session, the way a real sign-in
 * leaves them. Returns the component user id (the JWT `subject`) and a client
 * acting with that identity. Most fixtures do not need this: `requireUser` reads only
 * the app table, so `t.withIdentity({ subject })` with `users.authUserId` is enough.
 * Use it where the code reads the auth user server-side (contact proofs, linking,
 * e-sign email, review invitations).
 */
export async function authUser(t: T, input: AuthUserInput) {
  const c = registerAuth(t);
  const now = Date.now();
  const user = (await t.mutation(c.adapter.create, {
    input: {
      model: "user",
      data: {
        name: input.name ?? input.email.split("@")[0],
        email: input.email.toLowerCase(),
        emailVerified: input.emailVerified ?? true,
        image: input.image,
        phoneNumber: input.phoneNumber,
        phoneNumberVerified: input.phoneNumberVerified,
        createdAt: now,
        updatedAt: now,
      },
    },
  })) as { _id: string };
  const session = (await t.mutation(c.adapter.create, {
    input: {
      model: "session",
      data: {
        token: `token-${user._id}-${now}`,
        userId: user._id,
        // Long enough for suites that move the clock forward by months.
        expiresAt: now + 365 * 86_400_000,
        createdAt: now,
        updatedAt: now,
      },
    },
  })) as { _id: string };
  return {
    authUserId: user._id,
    sessionId: session._id,
    as: t.withIdentity({ subject: user._id, sessionId: session._id }),
  };
}

/** Reads a component user row (for assertions). */
export async function readAuthUser(t: T, authUserId: string) {
  const c = registerAuth(t);
  return t.query(c.adapter.findOne, {
    model: "user",
    where: [{ field: "_id", value: authUserId }],
  });
}

/** Number of live session rows for an auth user (for revocation assertions). */
export async function sessionCount(t: T, authUserId: string) {
  const c = registerAuth(t);
  const result = (await t.query(c.adapter.findMany, {
    model: "session",
    where: [{ field: "userId", value: authUserId }],
    paginationOpts: { cursor: null, numItems: 100 },
  })) as { page: unknown[] };
  return result.page.length;
}
