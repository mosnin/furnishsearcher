import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { currentAuthUser } from "./lib/authUsers";
import { requireUser } from "./lib/auth";
import { currentEmailProof, emailContactMode } from "./lib/emailContact";
import { canonicalEmail, EMAIL_PROOF_LIFETIME } from "../lib/email-contact";
import { userError } from "./lib/errors";

export const settings = query({
  args: {},
  returns: v.object({
    enabled: v.boolean(),
    confirmed: v.boolean(),
    email: v.union(v.string(), v.null()),
    expiresAt: v.union(v.number(), v.null()),
    mode: v.union(v.literal("test"), v.literal("prod")),
  }),
  handler: async (ctx) => {
    const user = await requireUser(ctx),
      mode = emailContactMode();
    return {
      enabled: user.messageEmailsEnabled === true,
      confirmed: currentEmailProof(user, mode),
      email: user.notificationEmail ?? null,
      expiresAt: user.notificationEmailExpiresAt ?? null,
      mode,
    };
  },
});

export const setMessageEmails = mutation({
  args: { enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { enabled }) => {
    const user = await requireUser(ctx);
    if (!enabled) {
      // Revoke the binding as well, so an old proof cannot silently re-enable it.
      await ctx.db.patch(user._id, {
        messageEmailsEnabled: false,
        notificationEmail: undefined,
        notificationEmailVerifiedAt: undefined,
        notificationEmailExpiresAt: undefined,
        notificationEmailMode: undefined,
        notificationEmailProofAfter: Math.floor(Date.now() / 1000) + 1,
        notificationEmailRevision: (user.notificationEmailRevision ?? 0) + 1,
      });
      return null;
    }
    return confirmEmail(ctx, user);
  },
});

/**
 * Records a message-email proof only from the signed-in account's own verified email,
 * read server-side with a live session. Client input never establishes a proof.
 */
async function confirmEmail(ctx: MutationCtx, user: Doc<"users">) {
  const authUser = await currentAuthUser(ctx),
    now = Date.now();
  if (
    !authUser ||
    authUser._id !== user.authUserId ||
    authUser.emailVerified !== true
  )
    throw userError(
      "Confirm your account email first, then turn on message emails. Contact support if it is unavailable.",
    );
  const email = canonicalEmail(authUser.email),
    mode = emailContactMode();
  await ctx.db.patch(user._id, {
    messageEmailsEnabled: true,
    notificationEmail: email,
    notificationEmailVerifiedAt: now,
    notificationEmailExpiresAt: now + EMAIL_PROOF_LIFETIME,
    notificationEmailMode: mode,
    notificationEmailRevision: (user.notificationEmailRevision ?? 0) + 1,
  });
  await ctx.scheduler.runAt(
    now + EMAIL_PROOF_LIFETIME,
    internal.emailContacts.expire,
    {
      userId: user._id,
      expiresAt: now + EMAIL_PROOF_LIFETIME,
    },
  );
  return null;
}

export const expire = internalMutation({
  args: { userId: v.id("users"), expiresAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (
      user?.notificationEmailExpiresAt === args.expiresAt &&
      Date.now() >= args.expiresAt
    )
      await ctx.db.patch(user._id, { notificationEmailExpiresAt: undefined });
    return null;
  },
});

// One attempt per account. A public action must never be an arbitrary-recipient mail relay.
export const claimWelcome = internalMutation({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ userId: v.id("users"), email: v.string(), name: v.string() }),
  ),
  handler: async (ctx) => {
    const user = await requireUser(ctx),
      authUser = await currentAuthUser(ctx);
    if (
      user.welcomeEmailAttemptedAt !== undefined ||
      !authUser ||
      authUser._id !== user.authUserId ||
      authUser.emailVerified !== true
    )
      return null;
    let email: string;
    try {
      email = canonicalEmail(authUser.email);
    } catch {
      return null;
    }
    await ctx.db.patch(user._id, { welcomeEmailAttemptedAt: Date.now() });
    return { userId: user._id, email, name: user.name };
  },
});
