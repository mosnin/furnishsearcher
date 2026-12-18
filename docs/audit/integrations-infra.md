# Audit: integrations-infra

## Map

Scope: integrations and infra. Read-only audit; the working tree already has uncommitted changes from other agents (providers.tsx now uses ConvexProviderWithClerk, convex/auth.config.ts exists, ably/mux/vitest were added to package.json). Those were left alone.

**Files and what they do**
- `convex/http.ts`: the only Convex HTTP route, `POST /webhooks/creem`. It verifies an HMAC-SHA256 signature, does an idempotency lookup in `webhookEvents`, then dispatches to `internal.payments.applyCheckoutCompleted`, `upsertSubscription` or `patchSubscriptionStatus`, and records the event.
- `convex/creem.ts`: two public actions, `createSubscriptionCheckout` and `createFeatureListingCheckout`. Each POSTs to the Creem `/v1/checkouts` API and then calls the public mutation `api.payments.recordPendingCheckout`.
- `convex/payments.ts`:
  - Public queries: `getActiveSubscription`, `getPaymentsByUser`, `resolveUserId`.
  - Public mutation: `recordPendingCheckout`.
  - Internal: `findWebhookEvent`, `recordWebhookEvent`, `applyCheckoutCompleted` (marks the payment complete and sets `listing.featured` / `featuredUntil` for 30 days), `upsertSubscription`, `patchSubscriptionStatus`, `findUserByClerkId`, `findPaymentByCheckoutId`.
- `convex/emails.ts` ("use node", Resend). It creates a module-level Resend client.
  - Internal actions: `sendNewMessageNotification` (scheduled from `messages.ts:92`), `sendListingApprovedEmail` and `sendListingRejectedEmail` (from `listings.ts` approve/reject), `sendSavedSearchAlerts` (from `listings.ts:137` publish and `listings.ts:326` approve; reads `internal.savedSearches.getAlertMatchesInternal`).
  - Public actions: `sendWelcomeEmail` (called from `app/onboarding/page.tsx:66`) and `sendContactEmail` (called from `app/contact/contact-form.tsx:39`).
- `convex/files.ts`: `generateUploadUrl` mutation and `getUrl`, which is a mutation even though it only reads. Both are used by `components/photo-upload.tsx:35-36`.
- `app/api/webhooks/creem/route.ts`: Next.js fallback proxy. It forwards the body and signature to `${NEXT_PUBLIC_CONVEX_URL with .cloud→.site}/webhooks/creem`.
- `app/billing/success/page.tsx` and `app/billing/cancel/page.tsx`: static server pages that link to `/dashboard/landlord/billing`. The cancel page is never used as a redirect target.
- `components/checkout-button.tsx`:
  - `SubscriptionCheckoutButton` is used by `app/pricing/page.tsx`, for `landlord_pro` and `landlord_premium` only.
  - `FeatureListingButton` is used by `app/dashboard/landlord/listings/page.tsx:316`.
  - Both call `api.users.getByClerkId` and then `api.creem.*` actions.
- `app/dashboard/landlord/billing/page.tsx`: consumes `api.payments.getActiveSubscription` and `api.payments.getPaymentsByUser` (useQuery with a client-supplied userId).
- `middleware.ts`: `clerkMiddleware`. It protects only `/dashboard(.*)` and `/onboarding(.*)` and uses the legacy Clerk matcher.
- `next.config.ts`: only sets `images.remotePatterns` (`images.unsplash.com`, `img.clerk.com`, `**.convex.cloud`).
- `app/layout.tsx`: sets `export const dynamic = "force-dynamic"` for the whole app.

**Integration inventory**
- **Clerk**
  - Env vars: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, the sign-in/up URLs, and `CLERK_JWT_ISSUER_DOMAIN`. That last one is a Convex env var read by the new `auth.config.ts` but missing from `.env.example`.
  - It also needs a Clerk JWT template named "convex".
  - Missing: a Clerk webhook for user.updated / user.deleted sync.
- **Convex**
  - Env vars: `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY`.
  - `convex.json` still has placeholder team and prodUrl values.
  - No `crons.ts`.
- **Resend**
  - Env vars: `RESEND_API_KEY` and `EMAIL_FROM`. Both must be set as Convex env vars, not just in Next.
  - Missing: a separate contact inbox variable, unsubscribe handling, bounce webhook, and payment receipt emails.
- **Creem**
  - Env vars: `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_PRODUCT_LANDLORD_PRO`, `CREEM_PRODUCT_LANDLORD_PREMIUM`, `CREEM_PRODUCT_TENANT_PLUS`, `CREEM_PRODUCT_FEATURE_LISTING`. All are Convex env vars.
  - The webhook URL must point at `https://<deployment>.convex.site/webhooks/creem`.
  - Missing: refunds, a customer portal, and expiry handling.
- **Image and tile hosts**
  - `images.unsplash.com`, `img.clerk.com` and `*.convex.cloud` (configured).
  - `unpkg.com` for Leaflet marker icons (`components/leaflet-map-inner.tsx:13-15`).
  - `tile.openstreetmap.org` tiles (`leaflet-map-inner.tsx:109`). OSM's tile usage policy forbids heavy production use, so a commercial tile provider is needed.
- **Ably and Mux**: the deps were just added to package.json, but no code imports them. No env vars are defined (`ABLY_API_KEY`, `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET` would be needed).
- **Cloudflare**: nothing exists (no R2, Images, Turnstile or Workers).
- **`NEXT_PUBLIC_APP_URL`**: in `.env.example` but never read anywhere.

**Dependency usage (grep of app, components, lib, convex)**
- Unused: `ably`, `@mux/mux-node`, `@mux/mux-player-react`, `nuqs`, `zod`, `@hookform/resolvers`, `date-fns`, `next-themes`, `@radix-ui/react-accordion`, `@radix-ui/react-toast`.
- Only referenced by unused shadcn files: `react-hook-form` (only `components/ui/form.tsx`, which nothing imports) and `@radix-ui/react-scroll-area` (only `ui/scroll-area.tsx`, which nothing imports).
- `components/ui/toast.tsx` and `toaster.tsx` are dead wrappers around sonner.
- `recharts` is imported statically in two `"use client"` pages (`app/market-insights/page.tsx:23`, `app/dashboard/landlord/analytics/page.tsx:21`).
- `leaflet` is correctly loaded through `next/dynamic` with `ssr: false` (`components/leaflet-map.tsx`).

## Findings

- **[critical/security]** `convex/payments.ts:46` `recordPendingCheckout` is a public `mutation` with no auth check. It takes `userId`, `listingId`, `purpose`, `amountCents` and `creemCheckoutId` from the client. Anyone can insert arbitrary `payments` rows for any user (polluting their billing history), and can pre-register a `creemCheckoutId` they control. `creem.ts:88` and `:133` call it via `api.` from an action.
  - Fix: Make it an `internalMutation` and call it with `internal.payments.recordPendingCheckout` from `creem.ts`. Derive `userId` from `ctx.auth` in the action.
- **[critical/security]** `convex/creem.ts:55` `createSubscriptionCheckout` and `createFeatureListingCheckout` (line 105) are public actions. They trust a client-supplied `userId` (and `listingId`) and never call `ctx.auth.getUserIdentity()`. The webhook then attaches the subscription to `metadata.userId` (`http.ts:156-160`). A caller can therefore start checkouts attributed to another user. The feature-listing checkout also never checks that the caller owns the listing, or that the listing is active.
  - Fix: Resolve the caller from `ctx.auth` inside the action through an internal query. Reject the call if `args.userId` doesn't match. For the feature checkout, load the listing and require `listing.landlordId === caller._id` and `status === 'active'`. Remove `userId` from the client args entirely.
- **[critical/bug]** `convex/http.ts:136` The handler switches on `event.type` and reads `event.data.*` (type at lines 6-30). Creem's documented webhook envelope is `{ id, eventType, created_at, object: {...} }`, with checkout and subscription fields nested under `object` (e.g. `object.subscription.id`, `object.metadata`, `object.order.amount`). If that's right, every real event falls through to `default` and is recorded as processed without any effect: payments never complete, listings are never featured, and subscriptions are never created. The event names are also off: Creem sends `subscription.update` and `subscription.expired` / `subscription.trialing`, while the code expects `subscription.updated` and `subscription.resumed`.
  - Fix: Re-type the event against Creem's current webhook docs (`eventType` and `object`). Map `subscription.update`, `subscription.paid`, `subscription.expired`, `subscription.trialing` and `refund.created` explicitly. Add a fixture-based test using a real sample payload.
- **[high/security]** `convex/payments.ts:8` `getActiveSubscription` (line 8) and `getPaymentsByUser` (line 30) are public queries keyed only by a client-provided `userId`, with no auth check. Any user who knows or guesses an Id can read another user's full payment history and subscription status (IDOR). `resolveUserId` (line 286) is also public and maps any Clerk id to a Convex user id.
  - Fix: Drop the `userId` arg and resolve the caller from `ctx.auth`. Allow admins to pass a target user explicitly. Make `resolveUserId` internal or delete it (it is unused).
- **[high/bug]** `convex/emails.ts:7` `new Resend(process.env.RESEND_API_KEY)` runs at module load. Resend v4.8.0 throws `Missing API key` when the key is undefined (`node_modules/resend/dist/index.js:542-544`). In any Convex deployment without `RESEND_API_KEY`, the whole emails module fails to load, so pushes fail or every scheduled email action errors. That includes the ones scheduled from `messages.sendMessage` and `listings.approve` / `reject`.
  - Fix: Create the client lazily inside a helper (`getResend()`). If the key is absent, log and no-op.
- **[high/security]** `convex/emails.ts:40` `sendWelcomeEmail` is a public action that sends a branded email to any arbitrary `toEmail` with no auth or rate limit, making it an open spam relay. `sendContactEmail` (line 67) is also public, with no captcha or rate limit, and attacker-controlled `replyTo`.
  - Fix: Make `sendWelcomeEmail` internal and schedule it from `users.store` / onboarding using the authenticated user's email. For contact, add Cloudflare Turnstile verification plus a per-IP or per-email rate limit (e.g. the `@convex-dev/rate-limiter` component).
- **[high/security]** `convex/files.ts:4` `generateUploadUrl` has no auth check, so anyone can mint unlimited Convex storage upload URLs (storage abuse and cost). There is no server-side size or MIME validation: the 5MB limit is client-only (`components/photo-upload.tsx`). Removed photos are never deleted from storage (orphans). `getUrl` (line 11) is a read-only `mutation` that takes `v.string()` instead of `v.id('_storage')`.
  - Fix: Require `ctx.auth` (and for listing photos, the landlord role). Validate the upload in a follow-up mutation by checking `ctx.db.system.get(storageId)` for size and contentType, and delete anything invalid. Make `getUrl` a query with `v.id('_storage')`. Add storage deletion when a photo is removed.
- **[high/bug]** `convex/payments.ts:139` `applyCheckoutCompleted` accepts `amountCents` and `currency` from the webhook but never writes them. Subscription payments therefore stay at `amountCents: 0` (`creem.ts:93`) and feature boosts at the hardcoded 2900 (`creem.ts:139`), so the billing history in `/dashboard/landlord/billing` shows wrong amounts.
  - Fix: Patch `amountCents` and `currency` from the webhook when they are present.
- **[high/bug]** `convex/payments.ts:147` Featured status is never revoked. No `convex/crons.ts` exists to clear `featured` after `featuredUntil`, and no refund or dispute event is handled, so a refunded boost stays featured. Repeat purchases also reset to now+30d instead of extending. The search sort (`listings.ts:249`) checks `featuredUntil`, but the `by_featured` index keeps stale `featured: true` rows.
  - Fix: Add a daily cron that unsets expired features. Handle `refund.created` by reverting `featured` and setting the payment status to `refunded`. Extend from `max(now, featuredUntil)`.
- **[high/perf]** `app/layout.tsx:6` `export const dynamic = 'force-dynamic'` in the root layout (added in commit 9d08847 to work around a missing Convex URL at build time) opts every route out of static rendering and caching. That includes the legal, marketing, guide and pricing pages, which are server components with no data. Every request is rendered on the server and nothing is CDN-cacheable.
  - Fix: Remove the flag from the root layout. Set `NEXT_PUBLIC_CONVEX_URL` at build time, and mark only the routes that need it as dynamic.
- **[high/bug]** `package.json:9` The `lint` script is `next lint`, but Next 16 removed that command: `node_modules/next/dist/cli` has no next-lint, so `npm run lint` fails. There is also no ESLint config file at all (no `eslint.config.*`), and `eslint-config-next` is pinned at 15.1.4 while next is 16.2.4.
  - Fix: Bump `eslint-config-next` to match 16.x. Add an `eslint.config.mjs` (flat config using `eslint-config-next`). Change the script to `eslint .`.
- **[medium/security]** `next.config.ts:3` No security headers are configured: no Content-Security-Policy, Strict-Transport-Security, X-Frame-Options / frame-ancestors, X-Content-Type-Options, Referrer-Policy or Permissions-Policy. `poweredByHeader` is not disabled.
  - Fix: Add an `async headers()` block with HSTS, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `frame-ancestors 'none'`. Add a CSP allowing Clerk, Convex (`*.convex.cloud` and wss), Creem, the tile host, and the future Ably/Mux domains. Set `poweredByHeader: false`.
- **[medium/security]** `middleware.ts:3` Middleware only requires sign-in for `/dashboard(.*)`. `/dashboard/admin(.*)` has no role gate at the edge, so admin UI chunks load for any signed-in user and protection relies on Convex checks. The matcher `/((?!.*\..*|_next).*)` is Clerk's legacy pattern, and `middleware.ts` is deprecated in Next 16, which warns to rename it to `proxy.ts` (`node_modules/next/dist/build/index.js:651`).
  - Fix: Add a role check for `/dashboard/admin` using Clerk `sessionClaims` metadata, or redirect from the server layout. Adopt Clerk's current recommended matcher. Rename the file to `proxy.ts`.
- **[medium/bug]** `convex/http.ts:124` The idempotency check and the event record are not atomic: the event is read at line 124 and written at line 201, after the side effects. Concurrent retries can double-apply `upsertSubscription`. Events whose payment isn't found (`applyCheckoutCompleted` returns `payment_not_found`) are still recorded as processed and silently lost. Error details from the exception are echoed back in the 500 body (line 210).
  - Fix: Process each event in a single internal mutation that inserts the `webhookEvents` row first and then applies its effects. Store a processing outcome, return a generic 500 body, and log details server-side.
- **[medium/bug]** `convex/http.ts:77` `pickSubStatus` defaults to `active` for unknown events. `subscription.canceled` immediately sets `status: canceled` even when the period has been paid through, and `getActiveSubscription` (`payments.ts:16`) then hides the user's paid access. `subscription.expired` is not handled at all.
  - Fix: On cancel, keep the status `active` with `cancelAtPeriodEnd: true` until `currentPeriodEnd`. Map `expired` explicitly. Ignore unknown types rather than marking them active.
- **[medium/bug]** `components/checkout-button.tsx:45` `if (!convexUser?._id)` treats the loading state (`undefined`) the same as having no user. A signed-in user who clicks before the query resolves gets a 'Please finish onboarding first' toast and is pushed to `/onboarding`. The same pattern is at line 119. The button is not disabled while the user is loading.
  - Fix: Distinguish `undefined` (disable the button and show a spinner) from `null` (redirect to onboarding).
- **[medium/bug]** `components/checkout-button.tsx:58` The `successUrl` uses a `{CHECKOUT_ID}` placeholder (also at line 131), which is Stripe's convention; Creem appends its own query params (`checkout_id`, `order_id`, `signature`, ...) instead. `cancelUrl` is set to `/pricing?canceled=1` and `/dashboard/landlord/listings?canceled=1`, but neither page reads that param, and `app/billing/cancel/page.tsx` is never used as a target (orphan route). `creem.ts:78-79` sends `cancel_url` and `customer_email`, which may not be Creem checkout fields (Creem uses `customer: { email }`).
  - Fix: Use a plain `/billing/success` URL. On that page, verify Creem's redirect signature server-side and show the actual status. Point cancels to `/billing/cancel` or read `?canceled=1`. Align the request body with Creem's checkout API.
- **[medium/ux]** `app/billing/success/page.tsx:19` The page promises a confirmation email within a few minutes, but no payment or receipt email exists in `convex/emails.ts`. It also confirms success without verifying the checkout at all, and always links to `/dashboard/landlord/billing` (line 25) even for tenant-plan purchasers.
  - Fix: Add a receipt email triggered from the webhook, or remove the claim. Read the `checkout_id` / `signature` params and show the real status. Route by role.
- **[medium/perf]** `convex/savedSearches.ts:145` `getAlertMatchesInternal` does `ctx.db.query('savedSearches').collect()`, a full-table scan on every listing publish or approve, followed by an N+1 `ctx.db.get(s.userId)` per match. `emails.ts:390` then sends one Resend request per match sequentially, with errors swallowed and no batching. Resend's default rate limit will drop alerts at scale. Alerts are also scheduled at both `listings.ts:137` (publish) and `listings.ts:326` (approve), so the same listing can alert twice.
  - Fix: Add an index (e.g. `by_alerts_city` on `[emailAlerts, city]`) and query by it. Use `resend.batch.send` in chunks of 100, or fan out via scheduled actions. Record sent alerts per (search, listing) to dedupe.
- **[medium/legal]** `convex/emails.ts:488` Saved-search alert emails (and other notification emails) have no unsubscribe link and no physical postal address, both of which CAN-SPAM requires for commercial email. The welcome email (line 197-201) makes unsubstantiated claims ('300,000+ furnished rentals', 'no platform fees').
  - Fix: Add a signed one-click unsubscribe link with a `List-Unsubscribe` header, store email preferences on users, and add the company postal address to the footer. Replace the claims with accurate copy.
- **[medium/bug]** `convex/emails.ts:163` Every email CTA hardcodes `https://furnishfinder.com/...` (lines 163, 204-205, 310, 476, 565). `NEXT_PUBLIC_APP_URL` is defined in `.env.example` but never read, so staging and preview emails link to production, or to a domain the project may not own. The `conversationId` arg is passed but unused, so 'View Message' doesn't deep-link to the thread.
  - Fix: Read a `SITE_URL` Convex env var and build URLs from it. Link to `/dashboard/messages?c=<conversationId>`.
- **[medium/bug]** `convex/emails.ts:77` Contact form emails are sent `to: FROM`, which defaults to `noreply@furnishfinder.com`. Support messages land in a no-reply mailbox that is likely unmonitored. Unlike the other senders, this one has no try/catch, so the user sees a raw Resend error.
  - Fix: Add a `CONTACT_INBOX` env var for the recipient, and persist submissions to a `contactMessages` table as a backup.
- **[medium/perf]** `app/market-insights/page.tsx:23` `recharts` (~90-100KB gzipped plus d3 submodules) is imported statically into whole-page `'use client'` components. The same applies to `app/dashboard/landlord/analytics/page.tsx:21`. A public marketing page ships the full charting bundle in its first-load JS.
  - Fix: Move the chart sections into a client component loaded with `next/dynamic` (`ssr: false`, skeleton fallback). Keep the page shell as a server component.
- **[low/perf]** `package.json:13` Unused dependencies: `ably`, `@mux/mux-node`, `@mux/mux-player-react`, `nuqs`, `zod`, `@hookform/resolvers`, `date-fns`, `next-themes`, `@radix-ui/react-accordion`, `@radix-ui/react-toast`. `react-hook-form` and `@radix-ui/react-scroll-area` are only referenced by unimported `components/ui/form.tsx` and `ui/scroll-area.tsx`. `.npmrc` sets `legacy-peer-deps=true`, which masks peer conflicts. There is no `engines` field, although Next 16 needs Node >= 20.9.
  - Fix: Either wire up Ably and Mux (planned) or drop them. Remove the dead deps and UI files. Remove `legacy-peer-deps` once eslint-config-next is aligned. Add `"engines": {"node": ">=20.9"}`.
- **[low/visual]** `app/billing/success/page.tsx:6` The metadata title 'Payment Successful | FurnishFinder' combined with the root template `%s | FurnishFinder` (`app/layout.tsx:10`) renders as 'Payment Successful | FurnishFinder | FurnishFinder'. The cancel page has the same problem (`app/billing/cancel/page.tsx:6`).
  - Fix: Use `title: 'Payment successful'`.
- **[low/visual]** `app/billing/cancel/page.tsx:13` Both billing pages bypass the design tokens: hardcoded `bg-slate-50`, `bg-white`, `text-[#0f2044]`, `bg-[#1e3a8a]`, raw `<Link>` styled as buttons instead of `<Button asChild>`, red/emerald palette colors, and no site navbar or footer. `components/checkout-button.tsx` likewise hardcodes `bg-[#1e3a8a] hover:bg-[#0f2044]` (line 78) and `bg-amber-400` (line 150).
  - Fix: Use `bg-background`, `bg-card`, `text-foreground` and `text-primary` tokens with shadcn `Button` variants. Add a `featured` / accent button variant. Wrap the pages in the standard site layout.
- **[low/bug]** `app/api/webhooks/creem/route.ts:30` The fallback proxy derives the Convex HTTP host by replacing `.convex.cloud` with `.convex.site`, which breaks for custom Convex domains or self-hosted URLs. It also duplicates the canonical endpoint (two webhook URLs to keep in sync), and if Convex is unreachable the `fetch` throws with no try/catch.
  - Fix: Add an explicit `CONVEX_SITE_URL` env var, or delete this route and document the single Convex endpoint. Wrap the fetch and return a 502 on failure.
- **[low/bug]** `convex/creem.ts:7` Product IDs fall back to fake literals (`prod_landlord_pro`, etc.) when env vars are missing, so misconfiguration surfaces as an opaque Creem 4xx at checkout time rather than a clear config error. The `if (!productId)` check at line 69 can never trigger.
  - Fix: Throw a clear config error when the env var is unset, and drop the fallbacks.
- **[low/legal]** `components/leaflet-map-inner.tsx:109` Production map tiles come straight from `tile.openstreetmap.org`, whose usage policy disallows heavy commercial use. Marker icons are hotlinked from `unpkg.com` (lines 13-15), a third-party runtime dependency outside any CSP.
  - Fix: Use a commercial tile provider (MapTiler, Stadia, or Protomaps on Cloudflare R2). Self-host the marker assets.
- **[low/missing-feature]** `.env.example:1` `.env.example` is missing: `CLERK_JWT_ISSUER_DOMAIN` (required by the new `convex/auth.config.ts`), a `SITE_URL` for Convex, a contact inbox, and the Ably, Mux and Cloudflare (Turnstile / R2 / Images) keys. It doesn't say which variables must be set in the Convex dashboard versus Vercel; most are Convex-only. `NEXT_PUBLIC_APP_URL` is listed but unused. `convex.json` still has placeholder `team: your-team-name` and `prodUrl`.
  - Fix: Split `.env.example` into Next and Convex sections, add the missing keys, and delete or fill the `convex.json` placeholders.
- **[low/missing-feature]** `app/layout.tsx:8` There is no `public/` directory, so no favicon, apple-touch-icon or OG image. There is also no `app/robots.ts`, `app/sitemap.ts`, `app/manifest.ts` or `metadataBase`. Relative OG URLs therefore can't resolve, and listings aren't discoverable by crawlers.
  - Fix: Add `app/icon.png`, `opengraph-image.tsx`, `robots.ts`, and a `sitemap.ts` that paginates active listings. Set `metadataBase` from the site URL.

## Missing features

- Real-time messaging over Ably: Ably is in package.json but nothing imports it. There is no token-auth endpoint (a Convex action or Next route issuing Ably token requests scoped to conversation channels), no typing indicators, no presence or read receipts, and no push or SMS notifications.
- Listing video over Mux: the Mux deps are present but unused. Missing: a direct-upload URL action, an `/webhooks/mux` HTTP route (video.asset.ready), `videoAssetId`/`playbackId` fields on listings, signed playback, and a MuxPlayer on the listing page.
- Cloudflare: none exists. Candidates are Turnstile on contact, sign-up and inquiry forms; R2 or Cloudflare Images for photos instead of Convex storage (resizing variants, CDN); WAF and rate limiting in front of webhooks; and Workers or Queues as the future agentic/event bus.
- Convex crons: no `convex/crons.ts`. Needed for featured-listing expiry, subscription expiry, saved-search digests, stale-listing reminders and webhookEvents pruning.
- Rate limiting on public actions and mutations (contact, welcome, upload URL, messaging, inquiries).
- Clerk webhook (user.created/updated/deleted via svix) so Convex users stay in sync and get deleted on account deletion, which privacy compliance requires.
- Resend webhooks (bounces and complaints), an email-preference center, one-click unsubscribe, and transactional receipt emails for payments.
- Booking and payment flow comparable to Airbnb: rent collection, security deposits (the `payments.purpose` 'security_deposit' value exists but nothing uses it), host payouts, refunds, and a cancellation policy. FurnishedFinder's rough equivalents are background checks and lease e-signing.
- Creem customer portal or self-serve subscription cancellation, and plan-gated entitlements enforced server-side. No Convex function currently checks a subscription before granting landlord_pro or premium features.
- Tenant Plus purchase entry point: the plan exists in the schema and actions, but the pricing page renders no button for it.
- Observability: no error tracking (Sentry or equivalent), no analytics, no health-check route, no structured webhook failure alerts.
- CI pipeline (typecheck, lint, vitest, convex deploy) and preview environments; the lint command is currently broken.
- Host–guest workflow notifications beyond new-message email, for example booking request received, request accepted or declined, move-in reminders, and review prompts.

## Resolution status (backend pass: http, webhooks, Ably, Mux, Turnstile)

- Creem envelope mismatch: http.ts now normalizes {id, eventType, object} as well as the legacy {type, data}. The handler returns 503 when CREEM_WEBHOOK_SECRET is unset, and 500 responses no longer leak error details. Still open: atomic idempotency, subscription.expired handling and the default-active status (billing scope).
- Ably: convex/realtime.ts (internal publish via REST, no-op without ABLY_API_KEY) and app/api/realtime/token/route.ts (Clerk-authenticated, capability limited to the caller's 100 most recent conversation:<id> channels, 503 {enabled:false} when unset).
- Mux: convex/media.ts (direct upload, delete, getForListing) plus the /mux/webhook HMAC check (mux-signature t/v1, 5-minute tolerance, 503 when MUX_WEBHOOK_SECRET is unset).
- Turnstile: convex/lib/turnstile.ts verifyTurnstile, used by waitlist.join and inbound.submit (passes when TURNSTILE_SECRET_KEY is unset).
- crons.ts exists: booking expiry every 15 minutes; hourly stays, review windows and featured expiry.
- New env vars to document in .env.example (not edited here): ABLY_API_KEY, MUX_TOKEN_ID, MUX_TOKEN_SECRET, MUX_WEBHOOK_SECRET, TURNSTILE_SECRET_KEY, SUPPORT_EMAIL, APP_URL.
