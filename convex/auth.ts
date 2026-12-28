import {
  createClient,
  type AuthFunctions,
  type GenericCtx,
} from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { betterAuth, type BetterAuthOptions } from "better-auth/minimal";
import { APIError } from "better-auth/api";
import { emailOTP } from "better-auth/plugins/email-otp";
import { captcha } from "better-auth/plugins/captcha";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { DataModel, Doc } from "./_generated/dataModel";
import {
  internalAction,
  internalQuery,
  type MutationCtx,
} from "./_generated/server";
import authConfig from "./auth.config";
import { offboardNativeUser } from "./lib/accountOffboarding";
import { isAccountBlocked, isOffboarded } from "./lib/auth";
import { legacyLinkMatches } from "./authMigration";
import { authEmailRoute, type AuthEmail } from "./lib/authEmail";
import { queueNameSync } from "./lib/inbox";
import { syncUserSearchText } from "./lib/userSearch";
import { canonicalEmail } from "../lib/email-contact";
import { globePreview, previewPasswordOnly } from "./lib/globePreview";
import { previewProxyRequest } from "./lib/previewProxy";
import { CLIENT_IP_HEADER, trustedAuthRequest } from "../lib/auth-proxy";

/**
 * Better Auth on Convex. Everything here is read lazily: `createAuth` is only called
 * per request (routes are registered with `registerRoutesLazy`), so importing this
 * module (convex-test, `next build`, codegen) needs no environment (00-plan A2).
 */

async function linkedRow(ctx: MutationCtx, authUserId: string) {
  return ctx.db
    .query("users")
    .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
    .unique();
}

const EMAIL_REVOKE = (user: Doc<"users">) => ({
  messageEmailsEnabled: false,
  notificationEmail: undefined,
  notificationEmailVerifiedAt: undefined,
  notificationEmailExpiresAt: undefined,
  notificationEmailMode: undefined,
  notificationEmailProofAfter: Math.floor(Date.now() / 1000) + 1,
  notificationEmailRevision: (user.notificationEmailRevision ?? 0) + 1,
});

const PHONE_REVOKE = (user: Doc<"users">) => ({
  listingPhoneConsent: undefined,
  phoneVerified: false,
  phoneVerificationSource: undefined,
  phoneVerificationMode: undefined,
  phoneVerifiedAt: undefined,
  phoneVerificationExpiresAt: undefined,
  phoneRevision: (user.phoneRevision ?? 0) + 1,
  phoneProofAfter: Math.floor(Date.now() / 1000) + 1,
});

const authFunctions: AuthFunctions = internal.auth;

/** Component user triggers. They run in the same transaction as the auth write. */
export const authComponent = createClient<DataModel>(components.betterAuth, {
  authFunctions,
  triggers: {
    user: {
      // App rows are created by users.ensureCurrent, never here: linking needs a
      // verified email and an authenticated caller (02 section 4.3, 00-plan C2).
      onUpdate: async (ctx, newDoc, oldDoc) => {
        const user = await linkedRow(ctx, newDoc._id);
        if (!user || isOffboarded(user)) return;
        const patch: Partial<Doc<"users">> = {};
        const emailChanged =
          newDoc.email.toLowerCase() !== oldDoc.email.toLowerCase();
        if (emailChanged || (oldDoc.emailVerified && !newDoc.emailVerified)) {
          // A changed or unverified sign-in email revokes the message-email proof.
          if (user.notificationEmail !== undefined || user.messageEmailsEnabled)
            Object.assign(patch, EMAIL_REVOKE(user));
          if (emailChanged && newDoc.emailVerified) {
            try {
              patch.email = canonicalEmail(newDoc.email);
            } catch {
              /* keep the stored address when the new one is not a plain mailbox */
            }
          }
        }
        const phoneChanged =
          (newDoc.phoneNumber ?? null) !== (oldDoc.phoneNumber ?? null) ||
          (oldDoc.phoneNumberVerified === true &&
            newDoc.phoneNumberVerified !== true);
        // Only proofs this provider issued are tied to its phone record. Legacy proofs
        // are honored until their own expiry (decision D2, option B).
        if (phoneChanged && user.phoneVerificationSource === "betterAuth")
          Object.assign(patch, PHONE_REVOKE(user));
        if (newDoc.name !== oldDoc.name && newDoc.name.trim())
          patch.name = newDoc.name.trim();
        if (Object.keys(patch).length) {
          await ctx.db.patch(user._id, patch);
          if (patch.name !== undefined || patch.email !== undefined)
            await syncUserSearchText(ctx, user._id);
        }
        if (patch.name !== undefined && patch.name !== user.name)
          await queueNameSync(ctx, user._id);
      },
      onDelete: async (ctx, doc) => {
        const user = await linkedRow(ctx, doc._id);
        // The row is kept as a tombstone; listings unpublish and requests close.
        if (user) await offboardNativeUser(ctx, user, Date.now());
      },
    },
  },
});

export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi();

type AnyCtx = GenericCtx<DataModel>;

/** Delivers a sign-in email, or fails with a message the form can show. */
async function sendAuthEmail(ctx: AnyCtx, message: AuthEmail) {
  // Per-address cap on code emails (convex/authThrottle.ts). Better Auth logs a failed
  // send and still answers 200, so a throttled request reveals nothing either.
  if (message.kind === "otp" && "runMutation" in ctx) {
    const allowed = await ctx.runMutation(internal.authThrottle.allowCodeSend, {
      email: message.email,
    });
    if (!allowed)
      throw new APIError("TOO_MANY_REQUESTS", {
        message: "Too many codes were sent to this address. Try again later.",
      });
  }
  const route = authEmailRoute(process.env);
  if (route === "resend") {
    if ("runAction" in ctx) {
      await ctx.runAction(internal.authEmails.deliver, { message });
      return;
    }
    if ("scheduler" in ctx) {
      await ctx.scheduler.runAfter(0, internal.authEmails.deliver, { message });
      return;
    }
  }
  if (route === "capture" && "runMutation" in ctx && message.kind === "otp") {
    await ctx.runMutation(internal.authDevCodes.capture, {
      email: message.email.toLowerCase(),
      code: message.otp,
      type: message.type,
    });
    return;
  }
  if (route === "console" || route === "capture") {
    // Local development only (see lib/authEmail.ts). Never reached on a cloud deployment.
    console.log(
      message.kind === "otp"
        ? `[auth] ${message.type} code for ${message.email}: ${message.otp}`
        : `[auth] account deletion link for ${message.email}: ${message.url}`,
    );
    return;
  }
  throw new APIError("SERVICE_UNAVAILABLE", {
    message: "Email sign-in is not available right now. Try again later.",
  });
}

export function googleConfigured(env = process.env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function authOptions(ctx: AnyCtx) {
  const env = process.env;
  const siteUrl = env.SITE_URL;
  const plugins = [
    ...(previewPasswordOnly ? [] : [emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: "hashed",
      overrideDefaultEmailVerification: true,
      changeEmail: { enabled: true, verifyCurrentEmail: true },
      sendVerificationOTP: ({ email, otp, type }) =>
        sendAuthEmail(ctx, { kind: "otp", email, otp, type }),
    })]),
    // Turnstile on the sign-up and code endpoints, only when the secret is set (00-plan C9).
    ...(env.TURNSTILE_SECRET_KEY
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: env.TURNSTILE_SECRET_KEY,
            endpoints: [
              "/sign-up/email",
              "/sign-in/email",
              "/email-otp/send-verification-otp",
            ],
          }),
        ]
      : []),
    convex({ authConfig, jwks: env.JWKS }),
  ];
  return {
    appName: "Getaway",
    baseURL: siteUrl,
    ...(previewPasswordOnly ? {
      disabledPaths: ["/send-verification-email", "/change-email", "/delete-user", "/request-password-reset", "/reset-password"],
    } : {}),
    trustedOrigins: siteUrl ? [
      siteUrl,
      ...(globePreview ? ["https://furnishsearcher-git-codex-globe-vercel-demo-mosnins-projects.vercel.app"] : []),
    ] : [],
    secret: env.BETTER_AUTH_SECRET,
    database: authComponent.adapter(ctx),
    // Memory storage would not persist across Convex isolates.
    rateLimit: {
      enabled: true,
      storage: "database",
      // Fetched by Convex itself to check tokens, without a client IP; a shared
      // bucket there would let anyone starve token checks.
      customRules: {
        "/convex/jwks": false,
        "/convex/.well-known/openid-configuration": false,
      },
    },
    // The only IP Better Auth trusts is the one the Next route vouches for with the
    // proxy secret (lib/auth-proxy.ts, applied in createAuth). x-forwarded-for is
    // ignored: a direct caller to .convex.site chooses it freely.
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: !previewPasswordOnly,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
      // A sign-up with an address that already has an account gets the same generic
      // answer as a new one (no enumeration), so it must also get the same email: a
      // confirmation code for that account. Otherwise the form waits for a code that
      // never comes.
      onExistingUserSignUp: async ({ user }) => {
        if (previewPasswordOnly) return;
        await createAuth(ctx).api.sendVerificationOTP({
          body: { email: user.email, type: "email-verification" },
        });
      },
    },
    emailVerification: {
      autoSignInAfterVerification: true,
      // A password sign-in to an unconfirmed account sends a fresh code (the emailOTP
      // plugin turns this into a code email), so the form's code step has one.
      sendOnSignIn: !previewPasswordOnly,
    },
    account: {
      accountLinking: {
        enabled: true,
        requireLocalEmailVerified: true,
        trustedProviders: [],
        allowDifferentEmails: false,
      },
    },
    user: {
      deleteUser: {
        enabled: true,
        sendDeleteAccountVerification: ({ user, url }) =>
          sendAuthEmail(ctx, {
            kind: "delete-account",
            email: user.email,
            url,
          }),
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      freshAge: 60 * 10,
    },
    socialProviders: googleConfigured(env)
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID!,
            clientSecret: env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : {},
    databaseHooks: {
      session: {
        create: {
          // Suspended or offboarded accounts cannot open a new session.
          before: async (session) => {
            if (!("runQuery" in ctx)) return;
            const blocked = await ctx.runQuery(internal.auth.signInBlocked, {
              authUserId: session.userId,
            });
            if (blocked)
              throw new APIError("FORBIDDEN", {
                message:
                  "This account is not available. Contact support if you think this is a mistake.",
              });
          },
        },
      },
    },
    plugins,
  } satisfies BetterAuthOptions;
}

export const createAuth = (ctx: AnyCtx) => {
  const auth = betterAuth(authOptions(ctx));
  const handle = auth.handler;
  // Every HTTP request passes the proxy check before Better Auth reads its IP.
  const handler = async (request: Request) => {
    const incoming = globePreview && !process.env.AUTH_PROXY_SECRET
      ? await previewProxyRequest(request)
      : trustedAuthRequest(request);
    return handle(incoming);
  };
  return { ...auth, handler, fetch: handler };
};

export const signInBlocked = internalQuery({
  args: { authUserId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { authUserId }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_auth_user_id", (q) => q.eq("authUserId", authUserId))
      .unique();
    if (user) return isAccountBlocked(user);
    // Not linked yet: a suspended legacy account with this verified email blocks the
    // sign-in too, so suspension cannot be escaped by signing in afresh (00-plan C7).
    const authUser = (await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "_id", value: authUserId }],
    })) as { email: string } | null;
    if (!authUser) return false;
    let email: string;
    try {
      email = canonicalEmail(authUser.email);
    } catch {
      return false;
    }
    return (await legacyLinkMatches(ctx, email)).suspended;
  },
});

/** For a static JWKS: `npx convex run auth:rotateKeys | npx convex env set JWKS`. */
export const rotateKeys = internalAction({
  args: {},
  handler: async (ctx) => {
    const auth = createAuth(ctx);
    return await auth.api.rotateKeys();
  },
});
