# Sign-in and accounts (Better Auth on Convex)

globe signs people in with [Better Auth](https://www.better-auth.com) 1.7.30, running inside the Convex deployment through `@convex-dev/better-auth` 0.13.1. It replaces Clerk. The plan this implements is `docs/globe-delivery/02-better-auth-plan.md`, with the amendments in `docs/globe-delivery/00-plan.md` section 4 "1A".

## How it fits together

- **Sign-in methods.**
  - The primary method is a 6-digit email code (Better Auth `emailOTP`): it is valid for 10 minutes, allows 5 attempts and is stored hashed.
  - An optional password is available behind "Use a password instead". A password sign-up must confirm its email with a code before it gets a session.
  - Google appears only when it is configured (decision D3).
- **Where auth runs.**
  - The Better Auth tables live in the `betterAuth` Convex component (`convex/convex.config.ts`).
  - The routes are served by the Convex HTTP router at `/api/auth/*` (`convex/http.ts`, registered lazily).
  - The Next app forwards its own `/api/auth/*` to the deployment's `.convex.site` origin (`app/api/auth/[...all]/route.ts`, `lib/auth-server.ts`), so the session cookie is first-party.
  - The browser gets a 15-minute Convex JWT from `/api/auth/convex/token` (`ConvexBetterAuthProvider` in `app/providers.tsx`).
- **App accounts** (`convex/users.ts`).
  - The JWT `subject` is the Better Auth user id, stored as `users.authUserId`.
  - After every sign-in, the client calls `users.ensureCurrent({ referralCode? })`. It finds, links or creates the app row and returns `ready`, `pending_type` or `link_review`.
  - It reads name, email and verification server-side from the component, through a session-checked read (`convex/lib/authUsers.ts`). It never reads them from client input or JWT claims.
  - It refuses an unverified email.
  - New rows are travelers with `accountTypePending`; the person picks traveler or property owner once on `/onboarding`.
  - **No sign-in path creates or links an admin.** The only role writer is `applyAccountRole`, run by an existing admin.
- **Blocking (decision D4).**
  - Every Convex call re-reads the app row (`requireUser` / `findActiveUser` in `convex/lib/auth.ts`). `isAccountBlocked` covers deletion (`offboardedAt`, legacy `clerkDeletedAt`) and staff suspension (`suspendedAt`, `suspendedReason`).
  - A blocked account loses access on its next call, even with an unexpired token.
  - Blocked accounts cannot open a new session (`databaseHooks.session.create.before`).
  - `revokeAuthSessions(ctx, user)` deletes every session so no new token can be minted. It is the only place app code writes to the component tables.
- **Contact proofs.**
  - Message emails (`emailContacts.setMessageEmails`) require the signed-in user's verified sign-in email, read server-side with a live session. When that email changes or loses verification, the `user.onUpdate` trigger revokes the proof.
  - Phone proofs require a phone number verified by the sign-in account (`users.confirmPhone`). No SMS provider is configured (decision D2), so no new phone proof can be created yet.
- **Account deletion.**
  - `/account/security` sends a confirmation link by email. Opening it deletes the Better Auth user.
  - The `user.onDelete` trigger offboards the app row in the same transaction: it is kept as a tombstone, listings are unpublished, open housing requests are closed, and contact proofs are removed.
  - Messages, stays, documents and payment records are kept. Subscriptions are not cancelled automatically.
- **Route protection.**
  - `proxy.ts` redirects signed-out visitors away from `/dashboard/*`, `/onboarding/*` and `/account/security` to `/sign-in?redirect=…`. This is an optimistic check: it only looks for the session cookie.
  - Convex functions do the real authorization.
  - `returnTo` accepts only same-origin relative paths (`lib/auth-redirect.ts`).
- **Lazy configuration.** `convex/auth.ts` and `lib/auth-server.ts` read their environment on first use, not at import. `next build`, codegen and tests need no auth environment (00-plan A2; tested in `tests/auth-lifecycle.test.ts` and `tests/auth-frontend.test.ts`).

## Setup

1. **Install.** Run `npm install`. The versions are pinned: `better-auth` 1.7.30, `@convex-dev/better-auth` 0.13.1, and `convex-helpers` 0.1.136, the newest release that supports convex 1.48.
2. **Set the Convex environment.** Run `npx convex env set NAME value` for each variable in the table below. At minimum set `BETTER_AUTH_SECRET`, `SITE_URL`, `AUTH_EMAIL_MODE` and `AUTH_CONTACT_MODE`, and in production also `RESEND_API_KEY` with `AUTH_EMAIL_FROM` (or `EMAIL_FROM`).
3. **Optional static JWKS.** Run `npx convex run auth:rotateKeys`, then set the output as `JWKS`. This avoids a JWKS fetch on every token check.
4. **Set the Next environment.** Set `NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CONVEX_SITE_URL` (the `.convex.site` URL; it is derived from a `.convex.cloud` URL when unset). Set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=1` only when Google is configured on Convex.
5. **Optional: Google.** Create an OAuth client and register the redirect URI `${SITE_URL}/api/auth/callback/google`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on Convex, then set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=1`.
6. **Optional: Turnstile.** Set `TURNSTILE_SECRET_KEY` on Convex and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Next. This adds the captcha check to `/sign-up/email`, `/sign-in/email` and `/email-otp/send-verification-otp`.
7. **Local development.**
   - Point `SITE_URL` at the local Next origin.
   - Without `RESEND_API_KEY`, a local backend prints codes in the Convex log. A local backend means `NODE_ENV` is not `production` and `CONVEX_SITE_URL` is `http://127.0.0.1` or `http://localhost`.
   - With `AUTH_DEV_CODE_CAPTURE=1`, the backend stores codes for `npm run dev:preview` instead (`authDevCodes:latest`).
   - A cloud deployment never prints or stores a code, whatever `NODE_ENV` says.
8. **Rate limiting.**
   - Better Auth rate limits per client IP, using the database store. Requests that arrive through the Next `/api/auth` route carry the visitor's `x-forwarded-for`.
   - Requests sent straight to the `.convex.site` origin carry whatever header the client chose.
   - Without any IP, all such requests share one bucket per path. Check the limits once on the real hosting setup (see "Not verified" below).

### Environment variables

| Where | Variable | Required | Purpose |
|---|---|---|---|
| Convex | `BETTER_AUTH_SECRET` | yes | Signing and encryption secret. Generate with `openssl rand -base64 32`; never print it. |
| Convex | `SITE_URL` | yes | Public origin of the Next app. It is the Better Auth `baseURL` and the only trusted origin. |
| Convex | `CONVEX_SITE_URL` | built in | Set by Convex. It is the JWT issuer and decides "local" for dev email routing. Do not set it on cloud deployments. |
| Convex | `JWKS` | optional | Static JWKS from `auth:rotateKeys`. |
| Convex | `RESEND_API_KEY` | production | Sends sign-in codes, verification and deletion links. |
| Convex | `AUTH_EMAIL_FROM` | production | Sender for auth email. Falls back to `EMAIL_FROM`. |
| Convex | `AUTH_EMAIL_MODE`, `AUTH_CONTACT_MODE` | yes | `test` or `prod`. They partition message-email and phone proofs by environment and replace `CLERK_EMAIL_MODE` / `CLERK_CONTACT_MODE`, which are still read as a fallback for one release. |
| Convex | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional | Enable Google sign-in (D3). |
| Convex | `TURNSTILE_SECRET_KEY` | optional | Enables the captcha plugin. |
| Convex | `AUTH_DEV_CODE_CAPTURE` | local only | `1` stores codes in `devAuthCodes`. Refused unless the backend is local and Resend is off. |
| Convex | `AUTH_LEGACY_LINKING` | migration | Set to `off` at M3 to stop legacy linking. |
| Next | `NEXT_PUBLIC_CONVEX_URL` | yes | Convex deployment URL. |
| Next | `NEXT_PUBLIC_CONVEX_SITE_URL` | yes for custom domains | Where `/api/auth/*` is forwarded. Derived from a `.convex.cloud` URL when unset. |
| Next | `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` | optional | `1` shows the Google button. Set it only together with the Convex Google keys. |
| Next | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | optional | Shows the Turnstile widget. |
| Next | `NEXT_PUBLIC_SITE_URL` | optional | Public origin, for links. |
| Next (local) | `LOCAL_PREVIEW_*` | local only | Set by `npm run dev:preview`. See `docs/local-preview.md`. |
| Remove | `NEXT_PUBLIC_CLERK_*`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`, `CLERK_CONTACT_WEBHOOK_*` | | No longer read. Keep `CLERK_CONTACT_MODE` / `CLERK_EMAIL_MODE` until the `AUTH_*` names are set. |

## Decisions applied

- **D1: Path L capable.**
  - The code supports existing users. `users.authUserId` is the link, and legacy rows link on first sign-in only through a provider-verified email imported at M1 (`users.legacyVerifiedEmail`).
  - `users.email` was client-supplied before the migration and is never used as proof.
  - Exactly one matching row that is not an admin links, keeping its id, role, listings, threads and billing.
  - An admin match or an ambiguous match opens an `authLinkReviews` entry for an operator. A removed or already-linked row never links.
- **D2: phone sign-in plugin off; legacy phone proofs honored until expiry (Option B).**
  - Proofs with `phoneVerificationSource: "clerk"` stay valid until their own expiry, at most 30 days. Nothing reconciles them any more.
  - The phone dialog says "Phone confirmation is not available yet", and `confirmPhone` refuses until an SMS provider is added.
  - Hosts without an existing proof cannot show a phone number until then.
- **D3: Google only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.** The button shows only when `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=1`.
- **D4: 15-minute JWT plus block flags checked on every call.** `suspendedAt` / `offboardedAt` take effect on the next call. `revokeAuthSessions` stops new tokens.
- **D6: no referral-reward claims.**
  - `/referral` no longer promises "1 month of Pro"; it says that referrals carry no rewards.
  - Referral links are `/referral/join?ref=CODE`. The code is applied server-side by `ensureCurrent` to the caller's own new account (created within the last 7 days), never to a self-referral, never twice, and never from a blocked referrer.
  - `referrals.applyReferralCode`, which accepted any user's id, is deleted.
- **D8: AI search is for signed-in accounts only.** `guidedSearch.interpret` refuses signed-out callers and blocked accounts before any model request, and the guided search page asks visitors to log in.

## Operator runbook (02 section 6)

Run these on the production deployment with the production deploy key. Every step is idempotent.

- **M0: decide Path S or L.**
  - Run `npx convex run authMigration:legacyCounts '{"cursor":null}'`, and repeat with `continueCursor` until `isDone`. Add up `legacyUnlinked`, `withVerifiedEmail`, `linked` and `removed`.
  - If there are no real legacy users, follow Path S: skip M1 and M2, and do M3 at cutover.
- **Backfill deletion markers** (run once after deploy, and again before M3): `npx convex run authMigration:backfillOffboarded '{"cursor":null}'`.
  - It copies `clerkDeletedAt` or a legacy webhook tombstone onto `offboardedAt` and continues by itself.
  - Rows that already have `offboardedAt` are skipped, so a re-run touches only what is left. This replaces the old daily `accountOffboarding.reconcile`, which re-processed every removed row each day.
- **M1: import verified emails while Clerk still answers.**
  - With the Clerk production secret, page through `GET https://api.clerk.com/v1/users`.
  - For each user whose primary email has `verification.status === "verified"`, run `npx convex run authMigration:importLegacyEmail '{"clerkId":"user_…","email":"…"}'`.
  - The result is one of `imported`, `unchanged`, `no_row`, `removed`, `linked` or `invalid_email`. Keep the counts.
- **M2: link on first sign-in.**
  - This is automatic in `users.ensureCurrent`.
  - Review open cases with `npx convex run authMigration:openLinkReviews`.
  - After checking the person's identity out of band, run `npx convex run authMigration:approveLink '{"reviewId":"…","userId":"…"}'`. This links the row without changing its role. Otherwise run `authMigration:dismissLinkReview`.
- **M3: freeze legacy** (after the cutover window, for example 90 days; the client chooses):
  - Set `AUTH_LEGACY_LINKING=off`.
  - Run the backfill again.
  - Then remove `clerkContactSnapshots`, the `by_clerk_id` index, `clerkDeletedAt`, `clerkId` and `legacyVerifiedEmail` in a schema release. Also remove the `CLERK_*_MODE` fallback in `convex/authMigration.ts` and the `"clerk"` proof source.
  - Re-host or clear `users.avatar` values on `img.clerk.com` before the Clerk instance is shut down. `next.config.ts` still allows that host for legacy avatars.
- **Suspension (area E).**
  - Set `suspendedAt` / `suspendedReason` on the user, then call `revokeAuthSessions(ctx, user)`. Clearing `suspendedAt` restores access.
  - The admin UI for this is area E's work. In Phase 1 the fields, the checks and the helper exist.

## Not verified in this sandbox

The Convex backend, Clerk, Convex cloud and Resend are not reachable here, so these remain open:

- **Operator smoke P-OP1 (pending, not passed).** On a real deployment: sign up by code, sign in, link one known legacy account, delete an account, suspend and revoke.
- **Real email delivery.**
  - Resend sending and the look of the sign-in, verification and deletion emails in mail clients are unverified. The emails are rendered by `convex/lib/authEmail.ts`.
  - The Google OAuth round trip and Turnstile with real keys are also unverified.
- **Proxying through the Next route.**
  - Cookies and `/api/auth/convex/token` going through `app/api/auth/[...all]/route.ts` to a live `.convex.site` were not tested against a live deployment.
  - In tests, the full Better Auth HTTP flow (code request, sign-in, single-use code, expired and wrong codes, rate limit, blocked sign-in, triggers) runs through `convex/http.ts` in convex-test.
- **Rate limits.** Better Auth's per-IP buckets behind the production hosting/CDN headers.
- **Local preview.** `npm run dev:preview` and `scripts/local-role-previews.mjs` need a local Convex backend, which cannot be downloaded here.
- **Hosted QA scripts.** `scripts/hosted-*.mjs`, `scripts/public-*-smoke.mjs` and `scripts/insurance-readiness-smoke.mjs` still create Clerk users through `@clerk/backend`, which is no longer installed. They need a mailbox or a test-only code capture on the hosted deployment (an operator decision, 02 section 5.6) before they can be ported.
