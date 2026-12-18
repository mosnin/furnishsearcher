# Globe: Clerk to Better Auth migration plan

Branch `claude/kind-bell-7si9ym`. Working tree = Globe (`codex/furnished-finder-parity` @ `2c35c62`). This is a plan only; no source was changed while writing it.

Target stack: `@convex-dev/better-auth@0.13.1` (peer `better-auth >=1.7.25 <1.8.0`, `convex ^1.25`), `better-auth@1.7.30`. Globe has `convex@1.48.0` and `next@16.4.3` installed (package.json says `^16.4.3`; the task context said 16.2).

The invariants from `docs/auth-migration/convex-oauth.md` still apply and the design below follows them:

- Preserve every `users` document ID, role, listing relationship and offboarding state.
- Never infer or grant admin from an auth profile.
- Never link an existing account through an unverified email.
- New accounts keep the account-type selection step (`accountTypePending`).
- Offboarded accounts stay offboarded.
- The local demo keeps working until its replacement is verified.

Two items in the earlier 3f6a066 work conflict with these invariants and must not be ported: the `ADMIN_EMAILS` bootstrap promotion in `3f6a066:docs/architecture/backend-api.md` lines 22 and 197, and the client-supplied email/name upsert.

---

## 1. What was verified about the integration (source read + scratch experiments)

The packages were unpacked into `/tmp/claude-0/s/642927611377/scratchpad/ba/` (and `@better-auth/core@1.7.30` into `.../scratchpad/bacore/`). The package README only links to labs.convex.dev/better-auth, which this sandbox cannot reach, so everything below comes from the shipped `src/` and `.d.mts` files.

### 1.1 Package surface (`@convex-dev/better-auth@0.13.1` exports)

| Import | What it is | File read |
| --- | --- | --- |
| `@convex-dev/better-auth/convex.config` | `defineComponent("betterAuth")`; register with `app.use(betterAuth)` | `src/component/convex.config.ts` |
| `@convex-dev/better-auth` | `createClient`, `createApi`, `convexAdapter`, types `GenericCtx`, `CreateAuth`, `Triggers`, `AuthFunctions`. Throws if `convex < 1.25.0` | `src/client/index.ts` |
| `@convex-dev/better-auth/plugins` | `convex({ authConfig, jwks?, jwt?: { expirationSeconds, definePayload } })`, `crossDomain` | `src/plugins/convex/index.ts` |
| `@convex-dev/better-auth/client/plugins` | `convexClient()`, `crossDomainClient()` for `createAuthClient` | `src/client/plugins/index.ts` |
| `@convex-dev/better-auth/auth-config` | `getAuthConfigProvider({ basePath?, jwks? })` for `convex/auth.config.ts` | `src/auth-config.ts` |
| `@convex-dev/better-auth/nextjs` | `convexBetterAuthNextJs({ convexUrl, convexSiteUrl, jwtCache? })` returns `{ handler: {GET, POST}, getToken, isAuthenticated, preloadAuthQuery, fetchAuthQuery, fetchAuthMutation, fetchAuthAction }` | `src/nextjs/index.ts` |
| `@convex-dev/better-auth/nextjs/client` | `usePreloadedAuthQuery` | `src/nextjs/client.tsx` |
| `@convex-dev/better-auth/react` | `ConvexBetterAuthProvider({ client, authClient, initialToken? })`, `AuthBoundary` | `src/react/index.tsx` |
| `@convex-dev/better-auth/test` | `register(t, name = "betterAuth")` for convex-test. Ships as raw `src/test.ts` and uses `import.meta.glob` | `src/test.ts` |

Runtime dependencies pulled in: `convex-helpers ^0.1.128` (not currently in Globe), `jose ^6`, `zod ^4`, `semver`, `common-tags`, `@better-fetch/fetch`, `type-fest`.

### 1.2 How identity works (this sets the data-model design)

- **JWT claims.** The `convex()` plugin mints the Convex JWT at `GET {basePath}/convex/token`. Its claims are `sub = BetterAuth user._id` (`plugins/convex/index.ts:290`), `iss = CONVEX_SITE_URL` and `aud = "convex"`. The default payload is every Better Auth user field except `id` and `image`, plus `sessionId` and `iat`. In Convex this gives:
  - `identity.subject` = the Better Auth user id (a component document id string);
  - `identity.issuer` = `CONVEX_SITE_URL`;
  - `identity.email`, `identity.emailVerified`, `identity.phoneNumber` and `identity.phoneNumberVerified` when the phoneNumber plugin is on;
  - `identity.sessionId`.
- **Token lifetime.** The JWT lasts 15 minutes by default (`jwtExpirationSeconds = 60*15`).
- **Signing.** RS256 is required when `auth.config.ts` uses `customJwt` (`getJwksAlg`).
- **`authComponent.safeGetAuthUser(ctx)` / `getAuthUser(ctx)`** (`client/create-client.ts`) read the component `session` row by `identity.sessionId`, require `expiresAt > now`, then read the component `user` row by `identity.subject`. So the session check is server-side and authoritative, and a deleted session invalidates access immediately, even while the JWT is still valid.
- **Component tables.** Tables live inside the component (`src/component/schema.ts`): `user`, `session`, `account`, `verification`, `twoFactor`, `jwks`, `rateLimit` and others.
  - `user` has `email`, `emailVerified`, `phoneNumber`, `phoneNumberVerified` and an optional `userId` field.
  - Indexes on `user`: `email_name`, `userId`, `phoneNumber`.
  - App code reaches these only through `ctx.runQuery/runMutation(components.betterAuth.adapter.*)`. Available adapter functions: `create`, `findOne`, `findMany`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, `consumeOne`, `incrementOne`.
- **Triggers.** `createClient(components.betterAuth, { authFunctions: internal.auth, triggers: { user: { onCreate, onUpdate, onDelete } } })`, plus `export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi()` in `convex/auth.ts`. Triggers run as internal mutations through function handles, in the same transaction as the component write. They replace the Clerk webhooks.
- **`setUserId`** is deprecated since 0.9. The supported pattern is an app-side link, which here means a field on `users`.
- **`registerRoutes(http, createAuth, { cors? })`** mounts `GET`/`POST` on `/api/auth/*` and a redirect at `/.well-known/openid-configuration`. CORS is unnecessary when Next proxies the requests (see 1.4).
- **Not supported.** `session.cookieCache` is turned off with a warning (`plugins/convex/index.ts:110-121`).

### 1.3 Better Auth 1.7.30 options this plan relies on (from `@better-auth/core` `dist/types/init-options.d.mts` and plugin `.d.mts`)

- **Email and password.** `emailAndPassword: { enabled, requireEmailVerification, minPasswordLength, sendResetPassword, revokeSessionsOnPasswordReset, disableSignUp }`.
- **Email verification.** `emailVerification: { sendVerificationEmail, sendOnSignUp, sendOnSignIn, autoSignInAfterVerification, expiresIn }`.
- **Account linking.** `account.accountLinking: { enabled (default true), disableImplicitLinking, requireLocalEmailVerified (default true), trustedProviders, allowDifferentEmails (default false) }`.
  - `requireLocalEmailVerified: true` blocks the pre-registered-unverified-account takeover. Keep it on.
- **Account deletion.** `user.deleteUser: { enabled, sendDeleteAccountVerification, beforeDelete, afterDelete }`.
- **Hooks and sessions.** `databaseHooks`, `session.expiresIn`, `session.updateAge`, `session.freshAge`, `rateLimit.storage: "database"`.
- **`emailOTP` plugin.** `sendVerificationOTP({ email, otp, type: "sign-in" | "email-verification" | "forget-password" | "change-email" })`, `otpLength`, `expiresIn`, `allowedAttempts`, `storeOTP: "hashed"`, `overrideDefaultEmailVerification`, `disableSignUp`, `changeEmail: { enabled, verifyCurrentEmail }`.
- **`magicLink` plugin.** `sendMagicLink({ email, url, token })`, `storeToken: "hashed"`, `disableSignUp`.
- **`phoneNumber` plugin.** `sendOTP({ phoneNumber, code })`, `verifyOTP`, `requireVerification`, `signUpOnVerification`, `allowedAttempts`.
  - `/phone-number/verify` accepts `{ updatePhoneNumber: true, disableSession: true }`, which sets the signed-in user's `phoneNumber` and `phoneNumberVerified` (`plugins/phone-number/routes.mjs:215-380`).
- **Session revocation endpoints.** `/revoke-session`, `/revoke-sessions`, `/revoke-other-sessions` (`api/routes/session.mjs:380-458`).
- **`admin` plugin** (ban, impersonate, set-role). Not recommended here: it adds a second role store that conflicts with `users.role`.

### 1.4 Next.js wiring (from `src/nextjs/index.ts`, `src/react/index.tsx`, `src/utils/index.ts`)

- **`lib/auth-server.ts`.** `export const { handler, getToken, isAuthenticated, fetchAuthQuery, fetchAuthMutation, preloadAuthQuery } = convexBetterAuthNextJs({ convexUrl: NEXT_PUBLIC_CONVEX_URL, convexSiteUrl: NEXT_PUBLIC_CONVEX_SITE_URL })`.
  - It rejects a `*.convex.cloud` site URL.
  - `getToken` reads `next/headers` and calls `{site}/api/auth/convex/token` with the browser's cookies.
- **`app/api/auth/[...all]/route.ts`.** `export const { GET, POST } = handler;` proxies `/api/auth/*` to the Convex site.
  - It sets `x-better-auth-forwarded-host/proto`, which the component trusts only for exact `trustedOrigins` (`normalizeRequestOrigin` in `client/create-client.ts`).
  - Better Auth's `baseURL` should therefore be the Next origin (`SITE_URL`), with `trustedOrigins: [SITE_URL]`.
  - The `crossDomain` plugin is not needed because the browser only talks to its own origin.
- **Client.**
  - `createAuthClient({ plugins: [convexClient(), emailOTPClient(), phoneNumberClient()] })`.
  - `<ConvexBetterAuthProvider client={convex} authClient={authClient}>` replaces `ClerkProvider` + `ConvexProviderWithClerk`.
  - `authClient.convex.token()` replaces `getToken({ template: "convex" })`.
- **`initialToken`.** Passing it from the root server layout calls `headers()` and makes every route dynamic. Do not pass it from `app/layout.tsx` (see risk R9).

### 1.5 Scratch experiments (convex-test compatibility): passed

The scratch project is `/tmp/claude-0/s/642927611377/scratchpad/batest/`, with `convex@1.48.0`, `convex-test@0.0.65` and `vitest@5.0.5`, the same versions as Globe.

- **Test 1.** `betterAuthTest.register(t, "betterAuth")` → insert component `user` + `session` via `t.mutation(c.adapter.create, …)` → `t.withIdentity({ subject: user._id, sessionId: session._id })` → `authComponent.safeGetAuthUser` returns the user → `deleteMany({ input: { model: "session", where: [{ field: "userId", … }] }, paginationOpts })` → `safeGetAuthUser` returns `null`. **Passed.**
- **Test 2.** A real `betterAuth()` instance runs inside a convex-test action using `authComponent.adapter(ctx)`, `emailOTP` with OTP capture and the `convex()` plugin. `auth.api.sendVerificationOTP({ type: "sign-in" })` → `auth.api.signInEmailOTP` creates a user with `emailVerified: true`, and the `user.onCreate` trigger inserted the linked app row in the same transaction. **Passed.**
- **Caveats.**
  - convex-test requires a `convex/_generated` directory to exist (Globe has one).
  - `npx convex codegen` needs a configured deployment, so it could not be run here (see R3).

Conclusion: the backend auth logic can be tested end to end with convex-test. No real Convex backend is needed.

---

## 2. Inventory of every Clerk touchpoint in Globe

Counts are from grep: 207 files mention clerk/Clerk/CLERK_, of which 59 are scripts and 44 are tests. Every runtime and test touchpoint is listed below, grouped by area.

### 2.1 Packages, config and environment

| File | What it does | Replacement |
| --- | --- | --- |
| `package.json:42` `@clerk/nextjs ^6.39.8` (`@clerk/backend` used transitively by `app/api/local-preview/route.ts` and scripts) | Auth SDK | Remove. Add `better-auth@1.7.30` (pin exact, peer range `<1.8`), `@convex-dev/better-auth@0.13.1`, `convex-helpers` |
| `package.json:35` script `test:local-clerk-contact-events` | Clerk webhook smoke | Delete |
| `.env.example:2-9` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL` | See section 8 for the new variable list |
| `next.config.ts:8` `img.clerk.com` remote pattern | Clerk avatar images | Keep until stored `users.avatar` values pointing at img.clerk.com are re-hosted or cleared (R11), then remove |
| `convex/auth.config.ts:4` | `{ domain: CLERK_JWT_ISSUER_DOMAIN, applicationID: "convex" }` | `providers: [getAuthConfigProvider({ jwks: process.env.JWKS })]` (static JWKS optional; without it Convex fetches `{CONVEX_SITE_URL}/api/auth/convex/jwks`) |
| `convex/convex.config.ts` | Registers geospatial components | Add `import betterAuth from "@convex-dev/better-auth/convex.config"; app.use(betterAuth);` |
| `convex/lib/contacts.ts:3` `CLERK_CONTACT_MODE`, `convex/lib/emailContact.ts:4` `CLERK_EMAIL_MODE` | test/prod proof partition | Rename to `AUTH_CONTACT_MODE` / `AUTH_EMAIL_MODE`, reading the old names as fallback for one release |
| `components/ui-system/clerk-appearance.ts` | Styles Clerk widgets | Delete. New forms use Globe's own primitives |
| `components/public-experience/experience.css:34` `.w-auth-dialog .cl-rootBox, .cl-cardBox` | Clerk-specific selectors | Remove the `.cl-*` part. Keep the `.w-auth-dialog` dialog style |

### 2.2 Next.js runtime (provider, route guard, pages)

| File | What it does with Clerk | Replacement |
| --- | --- | --- |
| `app/providers.tsx:3-15` | `ClerkProvider` + `ConvexProviderWithClerk useAuth` | `ConvexBetterAuthProvider client={convex} authClient={authClient}` |
| `middleware.ts` | `clerkMiddleware`; `auth.protect()` on `/dashboard(.*)` and `/onboarding(.*)` | New `proxy.ts` (Next 16 name; `middleware.ts` still works but is deprecated). Use `getSessionCookie(request)` from `better-auth/cookies` as an optimistic check and redirect to `/sign-in?redirect=<path>`. Real authorization stays in Convex |
| `app/(auth)/sign-in/[[...sign-in]]/page.tsx`, `app/(auth)/sign-up/[[...sign-up]]/page.tsx` | `<SignIn/>` / `<SignUp/>` inside `AuthFrame` | Keep `AuthFrame` (`components/auth-frame.tsx`; `.public-auth`, `.public-auth-card` in `components/ui-system/public.css:1068-1094`) and render the new `<AuthForm mode="sign-in" / "sign-up">`. The catch-all segments can become plain `page.tsx`; add `redirect`-param handling |
| `components/public-experience/auth-context.tsx` | Modal with `<SignIn routing="virtual" forceRedirectUrl>`; closes on `isSignedIn` | Same `Modal` (`components/ui-system/primitives.tsx:292`, `className="w-auth-dialog"`, title "Log in or sign up"), rendering `<AuthForm mode="modal" returnTo>`. Close on `authClient.useSession().data` |
| `components/public-experience/account-state.tsx:3,9,13` | `useAuth().userId` → `getByClerkId` | `useConvexAuth()` + `api.users.current` |
| `app/account/page.tsx:4,29,145,217,224` | `useClerk().signOut({redirectUrl:"/"})`, `clerk.openUserProfile()` | `authClient.signOut()` then `router.replace("/")`. `openUserProfile` becomes a new `/account/security` page: email change, password, sessions, delete account (section 5.4) |
| `components/navbar.tsx:4,12` | `useAuth().isSignedIn`, `useClerk()` (sign out / open auth) | `useConvexAuth().isAuthenticated`, `authClient.signOut()` |
| `app/dashboard/layout.tsx:8,37-53,83,264` | `useAuth` redirect to `/sign-in`; `<UserButton>` | `useConvexAuth()` + `api.users.current`; replace `UserButton` with an avatar menu built from the existing `Menu` used in `navbar.tsx` (profile, account security, sign out) |
| `app/local-preview/preview-entry.tsx` and `app/api/local-preview/route.ts` | Clerk sign-in ticket for the reserved QA user, read from `.clerk/.tmp/keyless.json` | Section 5.6 |
| `lib/local-preview.ts:7,26` | Requires `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` starting `pk_test_` | Replace that condition with `NEXT_PUBLIC_CONVEX_SITE_URL` host `127.0.0.1` and `LOCAL_PREVIEW_ACCOUNT_FILE` present. Update `tests/local-preview.test.ts` (2 tests) |

**Pages and components that use `useAuth().userId` / `useUser()` only to call `api.users.getByClerkId({ clerkId })`.** There are 38 call sites in 33 files. They all become `useQuery(api.users.current, isAuthenticated ? {} : "skip")` with `useConvexAuth()`:

- `app/housing-request/page.tsx:5,100,104`
- `app/search/page.tsx:10,62,109`
- `app/search/guided/page.tsx:3,380`
- `app/onboarding/page.tsx:5,17-18,46` (see 5.3)
- `app/referral/page.tsx:5,27,32,147`
- `app/listings/[id]/page.tsx:18,95,107,115,161-205,334,488,580,603`
- `app/listings/[id]/request/page.tsx:5,47,53`
- `app/dashboard/page.tsx:5,12,16`
- `app/dashboard/tenant/page.tsx:4,28,33`
- `app/dashboard/tenant/saved/page.tsx:4,23,27`
- `app/dashboard/admin/users/page.tsx:3,28,31`
- `app/dashboard/admin/support/page.tsx:5,66,69`
- `app/dashboard/profile/page.tsx:6,55-64,159,175-180,223-225` (also reads `clerkUser.primaryEmailAddress.verification.status`; use `authClient.useSession().data.user.emailVerified`)
- `app/dashboard/reviews/page.tsx:11,21,24`
- `app/dashboard/rental-tools/[tool]/page.tsx:2,15,18`
- `app/dashboard/landlord/page.tsx:4,25,29`
- `app/dashboard/landlord/billing/page.tsx:5,55,58`
- `app/dashboard/landlord/requests/page.tsx:4,412`
- `app/dashboard/landlord/listings/page.tsx:4,48,57`
- `app/dashboard/landlord/listings/new/page.tsx:6,177,185`
- `app/dashboard/landlord/listings/[id]/edit/page.tsx:6,137,146`
- `app/dashboard/landlord/listings/[id]/location/page.tsx:10,27,30`
- `app/dashboard/landlord/listings/[id]/availability/page.tsx:5,23,27`
- `app/dashboard/landlord/analytics/page.tsx:7,33,44,47`
- `app/dashboard/messages/page.tsx:5,241,246,250`
- `app/dashboard/inquiries/page.tsx:5,25,28`
- `app/dashboard/inquiries/[id]/page.tsx:5,186,194`
- `components/dashboard/mobile-nav.tsx:15,73,76`
- `components/checkout-button.tsx:4,29-42,105-118`
- `components/contact-modal.tsx:4,39,50`
- `components/owner-protection-tools.tsx:4,178,181`
- `components/save-search-button.tsx:6,34-56`
- `components/public-experience/save-rental-button.tsx:3,12-13`
- `components/report-dialog.tsx:4,35,61` (`isSignedIn` only)
- `components/listing-phone-contact.tsx:5,105` (`isLoaded`/`userId` only)
- `components/use-listing-observation.ts:3,21` (`isLoaded`/`userId` only)

**Components that use `getToken({ template: "convex" })`** to send the Convex JWT to HTTP actions on the Convex site. Each becomes `(await authClient.convex.token()).data?.token`:

- `components/photo-upload.tsx:41,80`
- `components/listing-photo-editor.tsx:26,157`
- `components/profile-image-editor.tsx:14,68`
- `app/dashboard/inquiries/[id]/documents/page.tsx:513,552,618`
- `components/message-email-settings.tsx:19,34` (flow removed, see 5.2)
- `components/phone-verify-dialog.tsx:30,63` (flow replaced, see 5.2)

The HTTP actions that receive these tokens validate them only through `ctx.auth.getUserIdentity()`, so they need no change: `convex/files.ts:98`, `convex/documentFiles.ts:30,113`, `convex/profileImageFiles.ts:24`.

**Clerk-hosted contact management:**

- `components/phone-verify-dialog.tsx` (whole file). It uses `user.createPhoneNumber`, `prepareVerification`, `attemptVerification` and `useReverification`, then POSTs `/contacts/confirm`. See 5.2.
- `components/message-email-settings.tsx` (whole file). It uses `user.reload()`, `primaryEmailAddress.verification.status`, `clerk.openUserProfile()` and `confirmContact(token, { kind: "email", clerkId })`. See 5.2.
- `lib/confirm-contact.ts`. Client POST to `{site}/contacts/confirm`. Delete.

### 2.3 Convex backend

| File:line | What it does | Replacement |
| --- | --- | --- |
| `convex/schema.ts:462-529` `users.clerkId` (required) + `by_clerk_id` | Subject → app user | Add `authUserId: v.optional(v.string())` + index `by_auth_user_id`. Make `clerkId` optional (legacy, read only by linking). Keep `by_clerk_id` until the legacy window closes |
| `convex/schema.ts:467` `users.clerkDeletedAt` | Offboarding marker | Add `offboardedAt: v.optional(v.number())`. One helper `isOffboarded(u) = u.offboardedAt !== undefined \|\| u.clerkDeletedAt !== undefined`. Backfill, then later drop `clerkDeletedAt` (widen, migrate, narrow) |
| `convex/schema.ts:498` `phoneVerificationSource: v.literal("clerk")` | Proof provenance | `v.union(v.literal("clerk"), v.literal("betterAuth"))`. Legacy policy in 5.2 |
| `convex/schema.ts:443-460` `clerkContactSnapshots` | Clerk webhook contact/deletion tombstones | Keep read-only during the legacy window (existing deletion tombstones must still block legacy linking), then drop after a migration copies `deleted` into `users.offboardedAt` (already done by `accountOffboarding.reconcile`) |
| `convex/lib/auth.ts` (whole file) | `findActiveUser(ctx, clerkId)`, `assertSubjectActive`, `requireUser`, `subjectDeleted` | Rewrite (section 4.2). `findActiveUser(ctx, subject)` looks up `by_auth_user_id`. New `isActiveDoc(ctx, user)` for checks on other users. `subjectDeleted` becomes `isOffboarded(user)` |
| `convex/users.ts:21-57` `getOrCreate({ clerkId, name, email, avatar })` | Client-supplied profile upsert (email not proven) | `users.ensureCurrent()` with no args. Reads the Better Auth user server-side; performs linking (section 6) |
| `convex/users.ts:59-72` `getByClerkId({ clerkId })` | Self-only profile query | `users.current()` with no args. Keep `getByClerkId` as a temporary shim that ignores its arg, until the frontend is migrated |
| `convex/users.ts:176-244` `confirmPhone`, `confirmPhoneFromHttp`, `confirmPhoneProof` | Proof from JWT `phoneNumberVerified` + `iat` freshness + Clerk snapshot | `confirmPhone()` reads component `user.phoneNumber` / `phoneNumberVerified` via `authComponent.getAuthUser(ctx)` (authoritative, transactional); `source: "betterAuth"`. Delete the `FromHttp` variant and the `.clerk.accounts.dev` issuer check |
| `convex/users.ts:296-302`, `support.ts:360-361,487-488,602`, `lib/publication.ts:43-44,132-133`, `lib/accountRoles.ts:13-14`, `lib/messageAccess.ts:40-43,120-124`, `publicOwnerListings.ts:21-22`, `travelerDashboard.ts:182`, `reviewNotices.ts:143`, `housingRequests.ts:236`, `accountOffboarding.ts:10,55`, `adminAccounts.ts:66`, `lib/accountOffboarding.ts:10-12` | `clerkDeletedAt` / `subjectDeleted(user.clerkId)` on stored user docs | `isOffboarded(user)`. Doc-based, so legacy users who have not yet signed in with Better Auth stay active (their listings stay published) |
| `convex/reviews.ts:65,180`, `convex/lib/reviewInvitations.ts:28,50-51` | `findActiveUser(ctx, otherUser.clerkId)` | `isActiveDoc(ctx, otherUser)`. **Must not** become a subject lookup, or every unlinked legacy user reads as inactive |
| `convex/emailContacts.ts:36-135` `setMessageEmails({ clerkId, enabled })`, `confirmFromHttp`, `confirmEmail` | Proof from JWT `emailVerified` + `iat` + Clerk snapshot + `.clerk.accounts.dev` check | `setMessageEmails({ enabled })`. Enabling reads `authUser.email` / `emailVerified` server-side; no `clerkId` argument, no HTTP route. Keep `notificationEmailProofAfter` / revision bookkeeping |
| `convex/emailContacts.ts:137-166` `claimWelcome` | `identity.emailVerified/email` | Read `authUser` (same semantics) |
| `convex/contactHttp.ts` (whole) + `lib/contact-token.ts` + `convex/http.ts` route `/contacts/confirm` | JWT-`iat` HTTP proof endpoint | Delete (proof now comes from the DB read) |
| `convex/clerkContactWebhook.ts` (whole) + `lib/clerk-contact-event.ts` + `convex/http.ts:1,114-118` `/webhooks/clerk-contacts` | Svix-signed Clerk `user.created/updated/deleted` handler: contact snapshot, proof revocation, offboarding | Delete. Replaced by Better Auth `user` triggers (section 4.3). Keep `contactHash` by moving it to `lib/contact-hash.ts`; it is used by `convex/reviewInvitations.ts:12` and `convex/lib/reviewInvitations.ts:6` |
| `convex/lib/providerContacts.ts` `assertProviderContact` | Cross-checks the Clerk snapshot | Delete (the source of truth is now the same database) |
| `convex/lib/reviewInvitations.ts:10-29` `verifiedEmailAccount(email)` | Finds the unique account whose Clerk-verified primary email matches (snapshot hash index) | Query component `user` by `email` (index `email_name`, prefix on email), require `emailVerified === true`, `take(2)`, reject ambiguity, map to `users` by `authUserId` with `isActiveDoc` |
| `convex/reviewInvitations.ts:51-56` | `identity.emailVerified` + `verifiedEmailAccount(identity.email)` | `authUser.emailVerified` + same helper |
| `convex/rocketSignData.ts:49-86` | Uses `identity.email` for e-sign signer email | Use `authUser.email` and require `authUser.emailVerified` (today it does not check verification; flag as a behavior tightening) |
| `convex/payments.ts:177-188` `findUserByClerkId` (internal, no callers found) | Dead code | Delete |
| `convex/payments.ts:205-217` `resolveUserId({ clerkId })` | Self lookup | `resolveUserId()` with no args, or remove (check callers) |
| `convex/accountOffboarding.ts:26-48` `reconcile` | Re-applies deletion from `clerkContactSnapshots` | Keep for the legacy window. Add `offboardedAt` backfill |
| `convex/demoMigration.ts:8` | Finds the seeded demo owner by `clerkId: "qa-owner-search"` | Look up by `legacyKey` or by `authUserId`. Demo seed rows set `authUserId` only when a Better Auth account exists (5.6) |
| `convex/guidedSearch.ts:172-174`, `convex/listingPerformance.ts:176-182` | Rate-limit/observation actor key `${issuer}\|${subject}` | No code change. Keys change value at cutover, so counters reset once (acceptable) |
| `convex/identity.ts`, `files.ts`, `documentFiles.ts`, `emails.ts:69`, `profileImageFiles.ts`, and 34 `findActiveUser(ctx, identity.subject)` call sites in `availability.ts`, `geo.ts`, `listings.ts`, `messages.ts`, `phoneContacts.ts`, `referrals.ts`, `saved.ts`, `savedSearches.ts`, `reviews.ts:787`, `lib/reviews.ts:129`, `rocketSignData.ts:531`, `users.ts:93-126,282-285` | Identity-only checks | **No call-site change.** `findActiveUser(ctx, identity.subject)` keeps its signature and only its lookup index changes |
| `lib/contact-verification.ts:13,24,26` `phoneIsConfirmed` | Requires `clerkDeletedAt === undefined` and `source === "clerk"` | Use `isOffboarded`. Accept `"betterAuth"` (and `"clerk"` per the legacy policy in 5.2) |
| `lib/email-contact.ts:21,35` `emailProofCurrent` | `clerkDeletedAt === undefined` | Use `isOffboarded` |

### 2.4 Tests (convex-test)

- **Identity pattern.** 44 test files reference Clerk. The dominant pattern inserts `users` rows with `clerkId: "<name>"` and calls `t.withIdentity({ subject: "<name>" })`. There are about 200 `clerkId:` occurrences, and subjects include `owner`, `other`, `tenant`, `staff`, `stranger`, `admin` and `user_tenant`.
  - Replacement: a mechanical rename of `clerkId:` to `authUserId:` in fixtures. `withIdentity({ subject })` is unchanged.
  - This works because `findActiveUser` keys on `authUserId` and no session lookup happens in `requireUser` (see 4.2 for why).
- **Clerk-specific suites to rewrite or delete:**
  - `tests/clerk-contact-events.test.ts` (10 tests): delete, and replace with trigger tests.
  - `tests/contact-http.test.ts` (5): delete.
  - `tests/contact-verification.test.ts` (10) and `tests/email-contacts.test.ts` (6): rewrite. They build JWT claims (`emailVerified`, `phoneNumberVerified`, `iat`, `issuer: "https://synthetic.clerk.accounts.dev"`). Proof now comes from component `user` rows created with `betterAuthTest.register(t)` + `adapter.create`.
  - `tests/account-offboarding.test.ts` (8): today it triggers deletion through `clerkContactWebhook.apply`. Replace with deleting the Better Auth user through the adapter (fires `onDelete`) or `auth.api.deleteUser` in an action.
  - `tests/account-types.test.ts` (4): `getOrCreate` with `clerkId` becomes `ensureCurrent`.
  - `tests/local-preview.test.ts` (2): env shape.
- **New tests needed:** see section 7.

### 2.5 Scripts (59 files)

- Two scripts create Clerk users via `@clerk/backend` against the Clerk dev instance `ins_3L9oPR1TeW643w6zPX1vgsOFAxU` and the hosted dev deployment `cheerful-ferret-182`: `scripts/local-preview.mjs` and `scripts/local-role-previews.mjs`.
- About 25 others read `.clerk/.tmp/*.json`: the `hosted-*-fixtures.mjs`, `hosted-*-smoke.mjs` and `local-*-smoke.mjs` scripts.
- `scripts/local-clerk-contact-events-smoke.mjs` should be deleted.
- Replacement: one shared helper, `scripts/lib/auth-accounts.mjs` (5.6). Migrate scripts in a separate pass; they are not part of the app runtime and do not block the cutover.

### 2.6 Docs that describe Clerk behavior

- `docs/account-offboarding.md` and `docs/clerk-contact-reconciliation.md` describe Clerk behavior and must be rewritten.
- `docs/evidence/hosted-clerk-contact-events.json` becomes historical evidence only.

---

## 3. Target architecture (files to add)

```
convex/convex.config.ts        + app.use(betterAuth)
convex/auth.config.ts          providers: [getAuthConfigProvider({ jwks: process.env.JWKS })]
convex/auth.ts                 authComponent = createClient<DataModel>(components.betterAuth, { authFunctions: internal.auth, triggers })
                               export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi()
                               export const createAuth = (ctx) => betterAuth({...options})
                               export const rotateKeys = internalAction(...)   // for static JWKS
convex/authEmails.ts           OTP/verification email sender (Resend), dev capture (5.6)
convex/lib/auth.ts             findActiveUser / requireUser / isOffboarded / isActiveDoc / currentAuthUser
convex/authMigration.ts        legacy Clerk verified-email import + operator link tools (section 6)
convex/http.ts                 authComponent.registerRoutes(http, createAuth); remove Clerk + contacts routes
lib/auth-client.ts             createAuthClient({ plugins: [convexClient(), emailOTPClient(), phoneNumberClient()] })
lib/auth-server.ts             convexBetterAuthNextJs({...})
app/api/auth/[...all]/route.ts export const { GET, POST } = handler
proxy.ts                       optimistic cookie gate
components/auth/auth-form.tsx  Globe-styled sign-in/up (email code, password, optional Google)
components/auth/otp-input.tsx
app/account/security/page.tsx  email/password/sessions/delete
```

### 3.1 `createAuth` options (recommended)

```ts
betterAuth({
  baseURL: process.env.SITE_URL,               // Next origin; requests arrive via the Next proxy
  trustedOrigins: [process.env.SITE_URL!],
  secret: process.env.BETTER_AUTH_SECRET,
  database: authComponent.adapter(ctx),
  rateLimit: { enabled: true, storage: "database" }, // memory storage does not persist across Convex isolates
  emailAndPassword: { enabled: true, requireEmailVerification: true, minPasswordLength: 10,
                      revokeSessionsOnPasswordReset: true, sendResetPassword: … },
  emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true },
  account: { accountLinking: { enabled: true, requireLocalEmailVerified: true,
                               trustedProviders: [], allowDifferentEmails: false } },
  user: { deleteUser: { enabled: true, sendDeleteAccountVerification: … } },
  session: { expiresIn: 60*60*24*30, updateAge: 60*60*24, freshAge: 60*10 },
  socialProviders: googleConfigured() ? { google: { clientId, clientSecret } } : {},
  plugins: [
    emailOTP({ overrideDefaultEmailVerification: true, storeOTP: "hashed", otpLength: 6,
               expiresIn: 600, allowedAttempts: 5, sendVerificationOTP: sendAuthCode,
               changeEmail: { enabled: true, verifyCurrentEmail: true } }),
    ...(smsConfigured() ? [phoneNumber({ sendOTP: sendSms, allowedAttempts: 5 })] : []),
    convex({ authConfig, jwks: process.env.JWKS }),
  ],
})
```

- **Email OTP is the primary method.** It proves mailbox control, works across devices, and replaces Clerk's email-code UX. Magic link is optional; a code is enough and avoids a second URL-handling flow.
- **Google is enabled only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set on the Convex deployment.** The UI learns this from a server component reading `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`. Show nothing rather than a broken button.
  - Redirect URI: `${SITE_URL}/api/auth/callback/google`. This is the Next origin, not the Convex site as in the old Convex-Auth plan.
- **Conditional plugin list.** `createAuth({})` is called at module load by `registerRoutes`, so env reads must tolerate missing values. Keeping the plugin list conditional changes the client type surface; build `phoneNumberClient()` in unconditionally and guard its UI with a server flag.

---

## 4. Backend design

### 4.1 Schema changes (`convex/schema.ts`)

```ts
users: defineTable({
  authUserId: v.optional(v.string()),        // Better Auth component user _id; set once, never reassigned
  clerkId: v.optional(v.string()),           // legacy; was required
  legacyVerifiedEmail: v.optional(v.string()), // canonical, imported from Clerk export (section 6)
  offboardedAt: v.optional(v.number()),
  clerkDeletedAt: v.optional(v.number()),    // legacy; read via isOffboarded, dropped later
  phoneVerificationSource: v.optional(v.union(v.literal("clerk"), v.literal("betterAuth"))),
  ...unchanged fields
})
  .index("by_auth_user_id", ["authUserId"])
  .index("by_clerk_id", ["clerkId"])           // keep during legacy window
  .index("by_legacy_verified_email", ["legacyVerifiedEmail"])
```

Add a table `authLinkReviews { authUserId, email, candidateIds: v.array(v.id("users")), reason, createdAt, resolvedAt?, resolvedBy? }` for ambiguous links.

Converting `clerkId` from required to optional is a widening schema change, so existing documents remain valid. No document IDs change.

### 4.2 Identity mapping (`convex/lib/auth.ts`)

```ts
export const isOffboarded = (u: Doc<"users">) =>
  u.offboardedAt !== undefined || u.clerkDeletedAt !== undefined;

async function legacyTombstoned(ctx, u) {        // only while clerkContactSnapshots exists
  return !!u.clerkId && (await ctx.db.query("clerkContactSnapshots")
    .withIndex("by_clerk_mode", q => q.eq("clerkId", u.clerkId!)).take(2)).some(s => s.deleted);
}
export async function isActiveDoc(ctx, u) { return !isOffboarded(u) && !(await legacyTombstoned(ctx, u)); }

export async function findActiveUser(ctx, authUserId: string) {
  const u = await ctx.db.query("users").withIndex("by_auth_user_id", q => q.eq("authUserId", authUserId)).unique();
  return u && (await isActiveDoc(ctx, u)) ? u : null;
}
export async function requireUser(ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Please sign in to continue.");
  const u = await ctx.db.query("users").withIndex("by_auth_user_id", q => q.eq("authUserId", identity.subject)).unique();
  if (u && !(await isActiveDoc(ctx, u))) throw new Error("This sign-in account is no longer available.");
  if (!u) throw new Error("Complete your profile first.");
  return u;
}
export const currentAuthUser = (ctx) => authComponent.safeGetAuthUser(ctx); // session-validated
```

- **`requireUser` does not validate the session on every call.** Revocation is enforced through `offboardedAt`, which is checked on every call, plus the 15-minute JWT lifetime. This keeps the roughly 40 existing call sites to one indexed read and keeps convex-test fixtures session-free.
  - Paths that grant contact authority, role changes or account deletion call `currentAuthUser(ctx)` instead, which does require a live session row: `confirmPhone`, `setMessageEmails`, `applyAccountRole`, `ensureCurrent` and support/admin mutations.
  - Decision to confirm: if the client wants session revocation to take effect immediately everywhere, switch `requireUser` to `currentAuthUser`. Tests then need a session row per identity, via a `tests/helpers/auth.ts` `signedIn(t, name)` helper.
- **Rule for other users.** Code that checks whether some other user is active must use `isActiveDoc(user)`. It must never call `findActiveUser(user.clerkId)` or `findActiveUser(user.authUserId)`, because unlinked legacy users have no `authUserId`.

### 4.3 Triggers (replace `clerkContactWebhook`)

- **`user.onCreate(doc)`.** Do nothing beyond optionally creating nothing. App `users` rows are created by `ensureCurrent`, so that account-type onboarding and linking run with an authenticated caller. Do not insert app rows here: linking needs the verified-email rule, and a sign-up with an unverified password must not create a row bound to a legacy account.
- **`user.onUpdate(newDoc, oldDoc)`.** Look up `users` by `authUserId = newDoc._id`.
  - If `email` changed or `emailVerified` became false: revoke the notification-email proof (same field reset as `emailContacts.ts:43-52`), bump `notificationEmailRevision`, set `notificationEmailProofAfter = now/1000 + 1`, and update `users.email` to the new canonical email only if `newDoc.emailVerified`.
  - If `phoneNumber` changed or `phoneNumberVerified` became false: revoke the phone proof (same fields as `users.ts:258-268`) and clear `listingPhoneConsent`.
  - If `name` or `image` changed: optionally sync `name` / `avatar`, calling `queueNameSync` the same way `getOrCreate` does today.
- **`user.onDelete(doc)`.** `offboardNativeUser(ctx, user, Date.now())`, writing `offboardedAt` (`convex/lib/accountOffboarding.ts`; it already schedules `publication.reconcileOwner` and `accountOffboarding.closeRequests`). Better Auth deletes the user's sessions and accounts itself.
- **Ordering.** Triggers run inside the component write's transaction, so the Clerk-era ordering and uncertainty logic (`updatedAt` / `eventAt` ties, `uncertain` snapshots) is no longer needed.

### 4.4 Account lifecycle and session revocation

- **Self deletion.** `authClient.deleteUser()` (requires a fresh session or the email confirmation from `sendDeleteAccountVerification`) → Better Auth deletes the user → `onDelete` → offboard.
  - The `users` row is retained as a tombstone, as today.
  - The same email can sign up again later and gets a new `authUserId`. Linking ignores offboarded rows (section 6), so the new sign-up never resurrects the old account. This matches what Clerk did after a deletion.
- **Staff-initiated offboarding or suspension.** Globe has none today. 3f6a066 had suspension; if it is ported:
  - The mutation sets the app flag.
  - It calls `ctx.runMutation(components.betterAuth.adapter.deleteMany, { input: { model: "session", where: [{ field: "userId", value: user.authUserId }] }, paginationOpts: { cursor: null, numItems: 100 } })`, looping on `continueCursor`. This was verified in the scratch test.
  - `requireUser` also checks the flag, so access stops at once even with an unexpired JWT.
- **Do not use the Better Auth `admin` plugin.** Roles stay in `users.role`, changed only through `lib/accountRoles.ts:applyAccountRole` (no admin inference, no self-escalation).

---

## 5. Frontend and verification flows

### 5.1 Sign-in and sign-up UI (in Globe's existing design)

- **Constraint.** Reuse the existing look; add no new visual language.
  - Page shell: `AuthFrame` (`.public-auth`, `.public-auth-card`).
  - Dialog: `Modal` with `className="w-auth-dialog"` (440px, 24px radius, Instrument Sans; `components/public-experience/experience.css:34`).
  - Controls: Globe primitives `Button`, `Input` and `CheckField` from `components/ui-system/primitives.tsx`, plus `ds-input`, `ds-button ds-button--primary` and `w-black-button`.
- **`components/auth/auth-form.tsx` states:**
  1. **Email.** Email field, "Continue with email" (sends an OTP of type `sign-in`). A secondary "Use a password instead" link. "Continue with Google" above a divider, rendered only when Google is enabled.
  2. **Code.** Six-digit `OtpInput` with paste support, the email shown with a "Change" link, and "Resend code" with a 60-second countdown (the same pattern as `phone-verify-dialog.tsx:52-58`). Errors map to plain text.
  3. **Password (optional path).** Sign-in uses `authClient.signIn.email`. Sign-up uses `authClient.signUp.email` and then goes to the code step for `email-verification`, because `requireEmailVerification` is true.
  4. **Done.** Call `api.users.ensureCurrent`, then route as follows:
     - `accountTypePending` → `/onboarding`;
     - `link_review` → the "We need to confirm your account" panel;
     - otherwise `returnTo` or the role dashboard (`dashboardHome(role)` in `account-state.tsx`).
- **Redirect safety.** `returnTo` accepts only same-origin relative paths starting with `/` and not `//`.
- **Visual check.** Inspect `/sign-in`, `/sign-up`, the modal on `/search` (save button) and the account page signed out, at 390px and 1440px.

### 5.2 Email and phone verification

- **What Better Auth proves.**
  - `user.emailVerified` is true only after an email OTP, a verification link, or a social provider asserting `email_verified`.
  - `user.phoneNumberVerified` is true only after an SMS OTP via `/phone-number/verify`.
  - Globe records a native proof only by reading these fields server-side (`authComponent.getAuthUser`). It never infers verification from client input, `users.email` or `users.phone`.
- **Message emails** (`components/message-email-settings.tsx`):
  - "Turn on" calls `setMessageEmails({ enabled: true })`.
  - If `authUser.emailVerified` is false, the UI offers "Send code to <email>" (`authClient.emailOtp.sendVerificationOtp({ type: "email-verification" })` → `authClient.emailOtp.verifyEmail`), then retries.
  - "Manage account email" links to `/account/security`.
- **Phone** (`components/phone-verify-dialog.tsx`):
  - Flow: `authClient.phoneNumber.sendOtp({ phoneNumber })` → `authClient.phoneNumber.verify({ phoneNumber, code, updatePhoneNumber: true, disableSession: true })` → `api.users.confirmPhone({ phone })`, which requires `authUser.phoneNumber === canonicalPhone(phone) && authUser.phoneNumberVerified`.
  - **SMS is the gap.** Clerk sent the SMS; Globe has no SMS provider (no Twilio or other SDK in package.json, and no SMS env).
    - Until the client picks one and provides credentials (for example `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` or a from-number), the phoneNumber plugin stays off.
    - In that state the dialog shows "Phone confirmation is not available yet", and no phone proof is created.
    - Listing phone display (`listing-phone-contact.tsx`, `phoneContacts.ts`) depends on that proof, so hosts without an existing proof cannot show a phone number. **Decision needed.**
- **Legacy proofs.** Existing `phoneVerificationSource: "clerk"` and `notificationEmail*` proofs (30-day lifetime, `PHONE_PROOF_LIFETIME` / `EMAIL_PROOF_LIFETIME`) stop being reconciled when the Clerk webhook goes away.
  - **Option A (recommended):** revoke all legacy proofs at cutover with a migration. Users re-confirm through Better Auth.
  - **Option B:** honor them until natural expiry (at most 30 days), unreconciled.
  - Client decision. Default to A.
- **Mode partition.** `AUTH_EMAIL_MODE` / `AUTH_CONTACT_MODE` keep the test/prod proof separation. The `.clerk.accounts.dev` issuer checks (`emailContacts.ts:92-97`, `users.ts:213-219`) are deleted, because the issuer is always this deployment's `CONVEX_SITE_URL`. Proofs carry the deployment's mode, and the existing `phoneVerificationMode === contactMode()` check still isolates them.

### 5.3 Onboarding (`app/onboarding/page.tsx`)

- **Today.** The page sends `clerkId`, name, email and avatar from the Clerk client to `getOrCreate`, so the email is client-supplied.
- **New flow.**
  - `ensureCurrent()` takes no args and derives name, email and image from `authUser`.
  - It refuses (`"Confirm your email first"`) if `authUser.emailVerified` is false. This prevents unverified rows. Google users and email-OTP users are already verified; password users verify in step 5.1.3.
  - It returns `{ status: "ready" | "pending_type" | "link_review", user }`.
- **Role selection is unchanged.** `updateRole` → `applyAccountRole` allows exactly one self-selection of tenant or landlord while `accountTypePending`, and never admin. Referral and welcome email follow as now; `claimWelcome` reads `authUser`.

### 5.4 Account security page (replaces `clerk.openUserProfile()`)

`/account/security`, styled like `/account`:

- **Email.** Change via `emailOTP changeEmail` with `verifyCurrentEmail: true`. The `onUpdate` trigger revokes the old proof.
- **Password.** Set or change via `authClient.changePassword` with `revokeOtherSessions: true`.
- **Sessions.** `authClient.listSessions()` with per-session `revokeSession` and "Sign out other devices" (`revokeOtherSessions`).
- **Delete account.** With email confirmation. Show the existing offboarding consequences (listings unpublished, open requests closed), worded as in `docs/account-offboarding.md`.

### 5.5 Route protection and server components

- **`proxy.ts` matcher.** `/dashboard/:path*`, `/onboarding/:path*`, `/account/security`. With no session cookie, redirect to `/sign-in?redirect=<path>`. The check is optimistic: cookie presence only.
- **Pages are client components.** No Globe server component calls Clerk `auth()` / `currentUser()`; the grep found only `middleware.ts`. Protected pages stay client components with `useConvexAuth()`. The redirect in `app/dashboard/layout.tsx:52` stays as a second guard.
- **Server-rendered data.** If any page later needs authenticated server-side data, use `fetchAuthQuery` / `preloadAuthQuery` from `lib/auth-server.ts` in that page only.
- **Remains true:** the Convex functions do the authorization.

### 5.6 Local preview, dev email and scripts

- **Dev email capture.** `convex/authEmails.ts` sends through Resend (`RESEND_API_KEY`, `AUTH_EMAIL_FROM`).
  - When `RESEND_API_KEY` is absent and `AUTH_DEV_CODE_CAPTURE === "1"` and `CONVEX_SITE_URL` is `http://127.0.0.1:*`, it writes `{ email, code, type, expiresAt }` to a `devAuthCodes` table instead.
  - The capture code throws if any of those conditions is false (R6).
- **Local preview.** `scripts/local-preview.mjs` creates or reuses a reserved account `globe-preview-<role>@example.test`:
  - It signs up with email OTP through `POST {site}/api/auth/email-otp/send-verification-otp` and reads the code with `npx convex run authEmails:devCode`.
  - It verifies, then stores `{ email }` in a gitignored `.auth/.tmp/preview.json`.
  - `/api/local-preview` (guarded by the existing `localPreviewRequestAllowed`) runs the same OTP sign-in server-side and returns the response's `Set-Cookie` to the browser.
  - This uses a real Better Auth session; there is no bypass.
- **Fixtures.** `scripts/lib/auth-accounts.mjs` replaces `createClerkClient` usage in the hosted/local fixture scripts with the same OTP-capture flow. It works only against local deployments. Hosted dev deployments need a real mailbox or a test-only capture env set on that deployment (operator decision).

---

## 6. Data migration for existing Clerk users

**Unknown:** how many real (non-QA) users exist in the client's production deployment. No production deployment is selected in this checkout; the old doc saw only the local deployment and the hosted dev deployment `cheerful-ferret-182`. Step M0 below must answer this before choosing the path.

- **Path S (no real users).** If production has no real Clerk users, which must be confirmed by a query, delete the legacy fields after cutover. QA rows get re-created by fixtures.
- **Path L (real users exist):**
  - **M1: import verified emails while Clerk still runs.**
    - A one-off script reads Clerk's Backend API (`GET /v1/users`, paginated) with the production secret.
    - For each Clerk user whose primary email has `verification.status === "verified"`, it calls `internal.authMigration.importLegacyEmail({ clerkId, email: canonicalEmail(email), phoneVerified? })`.
    - That mutation sets `users.legacyVerifiedEmail` on the row with that `clerkId`. It skips offboarded rows and records conflicts where two rows map to the same email.
    - Why this is needed: `users.email` was client-supplied in `getOrCreate` and is **not** proof.
  - **M2: link on first Better Auth sign-in.** Inside `ensureCurrent`, when no row has `authUserId = subject`:
    1. Require `authUser.emailVerified === true`.
    2. Query candidates with `by_legacy_verified_email = canonicalEmail(authUser.email)`. Keep those with no `authUserId`, not offboarded and not legacy-tombstoned.
    3. **Exactly one candidate, not admin:** set `authUserId` on it (the ID, role, listings, threads and billing are preserved) and sync `name` / `email` from `authUser`. Do not touch `role`.
    4. **Exactly one candidate, `role === "admin"`:** do not auto-link. Insert `authLinkReviews` (`reason: "admin_account"`) and return `link_review`. An operator links with `npx convex run authMigration:approveLink '{"reviewId":…}'`. No admin is created or linked without a human step.
    5. **Two or more candidates:** `authLinkReviews` (`reason: "ambiguous"`), return `link_review`, and create no row.
    6. **Zero candidates:** create a new row (`role: "tenant"`, `accountTypePending: true`), the same as today's new-user path. A legacy user whose email was never verified in Clerk lands here. Support can merge through `approveLink` after manual proof.
    7. **Linking is idempotent and one-way.** A row with `authUserId` set is never re-linked; `authUserId` has a unique-lookup index, and the code asserts `.unique()`.
- **M3: freeze legacy.** After the cutover window, for example 90 days, which is the client's call:
  - stop honoring `legacyVerifiedEmail` linking;
  - drop `clerkContactSnapshots`, `by_clerk_id` and `clerkDeletedAt` (after copying it into `offboardedAt`);
  - make `clerkId` read-only history or remove it.
- **Avatars.** `users.avatar` may hold `img.clerk.com` URLs. Re-host them into Convex storage (`profileImages` flow) or clear them before the Clerk instance is shut down (R11).

---

## 7. Tests after migration

- **Default fixture.** Insert `users` with `authUserId: "<name>"` and call `t.withIdentity({ subject: "<name>" })`. This is a mechanical rename from `clerkId`; about 200 occurrences across 44 files can be changed with a codemod and reviewed by diff. No component is needed for these tests, because `requireUser` reads only the app table (4.2).
- **Contact, linking and lifecycle tests.** Use `tests/helpers/auth.ts`:

  ```ts
  import betterAuthTest from "@convex-dev/better-auth/test";
  export function registerAuth(t) { return betterAuthTest.register(t, "betterAuth"); }
  export async function authUser(t, c, { email, emailVerified, phoneNumber?, phoneNumberVerified? }) {
    const now = Date.now();
    const user = await t.mutation(c.adapter.create, { input: { model: "user", data: { name: "x", email, emailVerified, phoneNumber, phoneNumberVerified, createdAt: now, updatedAt: now } } });
    const session = await t.mutation(c.adapter.create, { input: { model: "session", data: { token: crypto.randomUUID(), userId: user._id, expiresAt: now + 3_600_000, createdAt: now, updatedAt: now } } });
    return { authUserId: user._id, as: t.withIdentity({ subject: user._id, sessionId: session._id }) };
  }
  ```

  This was verified in the scratch project. For trigger coverage, run real flows through `createAuth(ctx).api.*` inside a test action with OTP capture (also verified: `sendVerificationOTP` → `signInEmailOTP` fired `onCreate`). Some updates must go through `authComponent.adapter` or the Better Auth API instead of a raw `adapter.updateOne` without handles, because triggers fire only when the client passes `onUpdateHandle`. Test which calls fire them.
- **New test list (minimum):**
  - `ensureCurrent` creates a new pending-type tenant and refuses an unverified email.
  - Linking: a single legacy match links and preserves `_id`, role and listing ownership; an admin match goes to review; ambiguous goes to review; an offboarded or tombstoned candidate is never linked; an already-linked row is not re-linked; a different email does not link.
  - No admin is ever created or linked by a sign-in path, including a Google profile carrying arbitrary claims.
  - `confirmPhone` / `setMessageEmails` record a proof only when the component user is verified, and only for the matching number or email.
  - `onUpdate` email or phone change revokes the proof. `onDelete` offboards: listings hidden, requests closed (port the existing assertions from `tests/account-offboarding.test.ts`).
  - Session revocation: after `deleteMany` sessions, `currentAuthUser` is null and the contact-proof mutations refuse.
  - `verifiedEmailAccount` uses component emails, with the ambiguity guard.
  - `isActiveDoc` keeps unlinked legacy owners' listings published.
  - Dev code capture refuses unless every guard is met.
  - Frontend: `returnTo` sanitization unit test.
- **Gates.** `npx tsc --noEmit`, `npx vitest run` and `npm run build`. ESLint is broken at baseline, so it is not a gate until it is fixed separately.

---

## 8. Environment variables

**Convex deployment** (`npx convex env set`):

| Variable | Required | Notes |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | `openssl rand -base64 32`; never print it |
| `SITE_URL` | yes | Next origin, e.g. `http://localhost:3006` locally (per the old doc) and the production origin in prod |
| `CONVEX_SITE_URL` | built in | Provided by Convex; used as JWT issuer and JWKS host. Do not set it manually on cloud |
| `JWKS` | optional | Static JWKS from `npx convex run auth:rotateKeys`. Avoids a JWKS fetch on token verification. It must be set identically for `auth.config.ts` and the `convex()` plugin, or the plugin throws (`parseAuthConfig`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional | Enables Google. Redirect URI `${SITE_URL}/api/auth/callback/google` |
| `RESEND_API_KEY` (exists), `AUTH_EMAIL_FROM` | yes in prod | OTP, verification, reset and delete-confirm emails |
| SMS provider credentials (name depends on vendor) | optional | Enables phoneNumber |
| `AUTH_EMAIL_MODE`, `AUTH_CONTACT_MODE` | yes | `test` or `prod`; replaces the `CLERK_*_MODE` variables |
| `AUTH_DEV_CODE_CAPTURE` | local only | `1` enables `devAuthCodes`; ignored unless the site is 127.0.0.1 |
| Remove | — | `CLERK_JWT_ISSUER_DOMAIN`, `CLERK_CONTACT_WEBHOOK_SECRET`, `CLERK_CONTACT_WEBHOOK_INSTANCE_ID`, `CLERK_CONTACT_WEBHOOK_MODE`, `CLERK_CONTACT_MODE`, `CLERK_EMAIL_MODE` (after the fallback release) |

**Next.js:**

- Keep `NEXT_PUBLIC_CONVEX_URL`.
- Keep `NEXT_PUBLIC_CONVEX_SITE_URL`, which `lib/photos.ts:34` already reads; it must be the `.convex.site` URL.
- Add `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` (`0` or `1`).
- Remove all `*CLERK*` variables.
- `LOCAL_PREVIEW_*` changes as described in 5.6.

---

## 9. Ordered execution steps (each step ends with its verification)

0. **Baseline and inventory lock.**
   - Do: record `tsc` and `vitest` results (506 passing).
   - Do: re-run `grep -rn "@clerk\|clerkId\|CLERK_\|clerkDeletedAt\|getByClerkId" app components lib convex tests scripts` and save the count.
   - Do (M0): count real users and verified emails in each deployment that matters. This needs operator access; it cannot be done from this sandbox.
   - Verify: the numbers are recorded in this doc's appendix.
1. **Dependencies.**
   - Do: `npm i -E better-auth@1.7.30 @convex-dev/better-auth@0.13.1 convex-helpers`.
   - Verify: `npm ls better-auth convex` shows no peer warnings, and `tsc` is still clean.
2. **Component, schema widen, auth module.**
   - Do: `convex.config.ts` `app.use(betterAuth)`.
   - Do: schema additions from 4.1, all optional.
   - Do: `convex/auth.ts` with `createAuth`, triggers and `rotateKeys`; `convex/auth.config.ts` switched to `getAuthConfigProvider()`; `http.ts` `registerRoutes`.
   - Do: regenerate `_generated` with `npx convex codegen` against a deployment. If unavailable, hand-add `betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;` to `convex/_generated/api.d.ts:315-318` plus the new modules (R3).
   - Verify: `tsc` passes, and a new convex-test does an OTP sign-in via `createAuth(ctx).api` with capture.
3. **Identity mapping.**
   - Do: rewrite `convex/lib/auth.ts` (4.2) and add `isOffboarded` / `isActiveDoc`.
   - Do: replace every `clerkDeletedAt` / `subjectDeleted` / `findActiveUser(other.clerkId)` site listed in 2.3.
   - Do: codemod tests from `clerkId:` to `authUserId:`.
   - Verify: `vitest` keeps the 506 baseline minus the Clerk-specific suites marked for deletion, with each deleted test accounted for in the PR description.
4. **`ensureCurrent`, linking and `authMigration`.**
   - Do: implement section 6 M2 and the operator tools, with the test list from section 7.
   - Verify: the linking tests pass and no code path writes `role: "admin"` except `applyAccountRole` by an existing admin (grep check).
5. **Contacts.**
   - Do: new `confirmPhone`, `setMessageEmails` and `claimWelcome`; `verifiedEmailAccount` on component emails; triggers `onUpdate` / `onDelete`.
   - Do: delete `contactHttp.ts`, `lib/contact-token.ts`, `lib/confirm-contact.ts`, `clerkContactWebhook.ts`, `lib/clerk-contact-event.ts` (move `contactHash`) and `lib/providerContacts.ts`; remove the routes from `http.ts`.
   - Verify: the rewritten contact and offboarding tests pass, and the legacy-proof migration (option A) is tested.
6. **Next wiring.**
   - Do: `lib/auth-client.ts`, `lib/auth-server.ts`, `app/api/auth/[...all]/route.ts`; `app/providers.tsx` → `ConvexBetterAuthProvider`; `proxy.ts` replaces `middleware.ts`.
   - Verify: `npm run build`. Then manually against a local backend (not runnable in this sandbox): `GET /api/auth/convex/jwks` returns keys, and a signed-in browser gets `useConvexAuth().isAuthenticated === true`.
7. **Auth UI in Globe design.**
   - Do: `AuthForm`, OTP input, sign-in and sign-up pages, modal in `auth-context.tsx`, dashboard avatar menu, `/account/security`, rewritten phone and email dialogs.
   - Verify: visual inspection (5.1) at both widths, keyboard-only pass, and error states (wrong code, expired code, rate-limited).
8. **Frontend call-site migration.**
   - Do: all 33 `getByClerkId` files to `api.users.current`, and the 6 `getToken` sites to `authClient.convex.token()`.
   - Verify: grep for `@clerk` returns 0 under `app/`, `components/` and `lib/`; `tsc` and build pass.
9. **Local preview and scripts.**
   - Do: 5.6, then migrate the scripts in batches.
   - Verify: `npm run dev:preview` opens the dashboard as the reserved account. This needs a local Convex backend, which cannot run in this sandbox (`version.convex.dev` is blocked), so it is marked as pending verification in that environment.
10. **Remove Clerk.**
    - Do: uninstall `@clerk/nextjs`; delete `clerk-appearance.ts` and the `.cl-*` CSS; remove the `CLERK_*` env reads and `.env.example` lines; rewrite `docs/account-offboarding.md` and `docs/clerk-contact-reconciliation.md` into `docs/auth.md`.
    - Verify: `grep -rni clerk app components lib convex tests` matches only intentional legacy-migration code in `convex/authMigration.ts`, `lib/auth.ts` (legacy tombstone) and the schema legacy fields.
11. **Deployment cutover (operator).**
    - Do: set the env from section 8 and push.
    - Do: run M1 while Clerk is still live.
    - Do: register the Google redirect if Google is used.
    - Do: smoke real sign-in, sign-up, verification, linking of one known legacy account, role isolation, listing visibility and account deletion.
    - Do: keep the Clerk instance read-only until linking is confirmed; then run the option A proof revocation and freeze legacy (M3) on schedule.
    - Verify: a written smoke receipt.

---

## 10. Risks and unknowns

- **R1: production user base unknown.** Determines path S or L. No production deployment is identified in this checkout (see `docs/auth-migration/convex-oauth.md`). Blocks step 11.
- **R2: SMS provider absent.** Without one, phone verification is unavailable, and listing phone display stops for hosts without a legacy proof (and for all hosts under option A). The client must choose a vendor and provide credentials.
- **R3: codegen in this sandbox.** `npx convex codegen` requires a configured deployment. Tried in the scratch project: "No CONVEX_DEPLOYMENT set" / "Could not find deployment". The `_generated` files may need a hand edit until a deployment is reachable. Mismatched generated types would be caught by `tsc`, but not at runtime.
- **R4: `requireUser` without a session check.** A revoked session keeps read access for up to the JWT lifetime (15 minutes) unless the user is also offboarded or suspended in the app table. Mitigation: offboard and suspend flags are checked on every call, and sensitive paths use `currentAuthUser`. The stricter option is in 4.2.
- **R5: legacy email trust.** `users.email` was client-supplied (`users.ts:21-57`). Linking must use only `legacyVerifiedEmail` from the Clerk export (M1). If the Clerk instance is shut down before M1 runs, legacy linking can only be done manually by support.
- **R6: dev code capture leaking to prod.** Guarded by three conditions and covered by a unit test. Never set `AUTH_DEV_CODE_CAPTURE` on cloud.
- **R7: email canonicalization mismatch.** Better Auth lowercases emails; Globe's `canonicalEmail` (`lib/email-contact.ts:4`) may apply more rules. Always compare `canonicalEmail(authUser.email)`. Not verified for plus-addressing or Unicode.
- **R8: trigger firing.** Triggers fire only for writes made through `authComponent.adapter(ctx)`, which is Better Auth's own path. A raw `components.betterAuth.adapter.updateOne` call from app code without handles skips them. Rule: app code never writes component `user` rows directly.
- **R9: `initialToken` and dynamic rendering.** Calling `getToken()` in `app/layout.tsx` makes every page dynamic and slower to first byte. Recommendation: no `initialToken` at root. Expect a brief signed-out flash on client-only pages; the existing `AccountLoading` states cover it.
- **R10: `better-auth` minor drift.** The peer range is `<1.8`. Pin exact versions; component upgrades may change schema and require a component migration.
- **R11: Clerk-hosted avatars.** These break when the Clerk instance is deleted. Re-host or clear them before shutdown.
- **R12: rate limits.** Better Auth rate limiting must use `storage: "database"` on Convex. The OTP send endpoints also need the Resend sending limits checked. Not load-tested.
- **R13: the 59 scripts and hosted dev evidence** (`docs/evidence/*`) reference Clerk accounts. They will not run until migrated; this does not block the app.
- **R14: cookie domain and HTTPS.** Production cookies are `__Secure-` prefixed. `getSessionCookie` handles both prefixes. Not tested here, because no browser round trip is possible in this sandbox (external hosts are blocked).
- **R15: 3f6a066 features that touch auth.** Suspension, admin audit and `ADMIN_EMAILS` bootstrap. Port suspension with session deletion as in 4.4. **Do not port `ADMIN_EMAILS` promotion.**
- **Unknowns.** Exact `labs.convex.dev/better-auth` guidance could not be fetched. Everything here comes from package source at the pinned versions, so re-check the docs at implementation time if the network allows.
