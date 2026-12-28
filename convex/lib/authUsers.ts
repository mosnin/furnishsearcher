import type { QueryCtx, MutationCtx } from "../_generated/server";
import { components } from "../_generated/api";
import { globePreview, previewIssuer } from "./globePreview";
type Ctx = QueryCtx | MutationCtx;

export type AuthUser = {
  _id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  phoneNumber?: string | null;
  phoneNumberVerified?: boolean | null;
  createdAt: number;
};

/**
 * The signed-in Better Auth user, read server-side from the component tables with a
 * live session check. Paths that grant contact authority, link accounts or change
 * roles use this, never JWT claims (00-plan C5).
 */
export async function currentAuthUser(ctx: Ctx): Promise<AuthUser | null> {
  const identity = await ctx.auth.getUserIdentity();
  // Convex verifies the dedicated Clerk issuer and audience. The 60-second
  // token contains the provider's verified primary email, never a client role.
  if (globePreview) {
    if (
      !identity ||
      identity.issuer !== previewIssuer ||
      typeof identity.email !== "string" ||
      identity.emailVerified !== true
    ) return null;
    return {
      _id: identity.subject,
      name: typeof identity.name === "string" ? identity.name : "",
      email: identity.email,
      emailVerified: true,
      createdAt: 0,
    };
  }
  // Tokens minted by the convex() plugin always carry the session id; anything else
  // has no session to check and therefore no server-side proof.
  if (!identity || typeof identity.sessionId !== "string") return null;
  const session = (await ctx.runQuery(components.betterAuth.adapter.findOne, {
    model: "session",
    where: [
      { field: "_id", value: identity.sessionId },
      { field: "expiresAt", operator: "gt", value: Date.now() },
    ],
  })) as { userId: string } | null;
  // The session must exist, be live and belong to the token's subject.
  if (!session || session.userId !== identity.subject) return null;
  return (
    ((await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "_id", value: identity.subject }],
    })) as AuthUser | null) ?? null
  );
}

/** Up to `limit` component users with exactly this (lowercase) email. Read only. */
export async function authUsersByEmail(ctx: Ctx, email: string, limit = 2) {
  const result = (await ctx.runQuery(components.betterAuth.adapter.findMany, {
    model: "user",
    where: [{ field: "email", value: email }],
    paginationOpts: { cursor: null, numItems: limit },
  })) as { page: AuthUser[] };
  return result.page;
}
