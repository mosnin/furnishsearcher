# 04 — Globe backend audit (convex/**, app/api/**, middleware.ts, next.config.ts)

Scope: branch `claude/kind-bell-7si9ym` at Globe tip (identical to `codex/furnished-finder-parity` 2c35c62). Read-only audit. Every finding below was verified by reading the cited code. Items that could not be verified in this sandbox are labelled **UNKNOWN**.

Method: enumerated all 245 exported public `query`/`mutation`/`action`/`httpAction` functions in `convex/*.ts` (script output: /tmp/claude-0/s/642927611377/scratchpad/pub.txt), then traced every one that does not call an auth helper directly into its helper (`requireBooking`, `requireConversation`, `requireDocument`, `requireBillingOwner`, `owned`, `ownedListing`, `scope`, internal functions reached through `ctx.runQuery/runMutation`, etc.).

## Summary

- **No critical authorization bypass found.** Every public mutation/action that touches private data reaches `requireUser` (convex/lib/auth.ts:34) plus an ownership/participant check, either directly or via helpers/internal functions (actions such as `creem.createSubscriptionCheckout` authorize inside `internal.payments.checkoutAccount`, payments.ts:250-263). Globe's backend is substantially more hardened than the 3f6a066 codebase.
- The launch blockers are: production error redaction (every user-facing message becomes "Server Error"), missing security headers, missing per-account rate limits on the three outbound-contact paths (messages, inquiries, housing requests), a third-party domain hard-coded in transactional email, and deep Clerk coupling that the Better Auth switch must handle deliberately.

| ID | Severity | Title |
|----|----------|-------|
| H1 | High | Plain `Error` everywhere; Convex redacts messages in production |
| H2 | High | No security headers / CSP / frame protection |
| H3 | High | No per-account rate limit on messages, inquiries, housing requests |
| H4 | High | `furnishfinder.com` hard-coded in transactional email + legal pages |
| H5 | High | Clerk coupling that breaks on Better Auth (migration-blocking list) |
| M1 | Medium | Anonymous contact form: per-email limit only (rotate email = unlimited) |
| M2 | Medium | `referrals.applyReferralCode` is unauthenticated and takes arbitrary `newUserId` |
| M3 | Medium | `marketInsights.recordSearch` limit keyed on client-chosen id; hot-row contention |
| M4 | Medium | Anonymous geocoding can exhaust the shared/global quota and block hosts |
| M5 | Medium | Anonymous AI search can exhaust the global daily cap |
| M6 | Medium | `listings.deleteListing` full-table scan of `savedListings` |
| M7 | Medium | Admin `listings.getAll` / `users.getAll` unbounded `.collect()` |
| M8 | Medium | `analytics.getListingPerformance/getListingStats` can read ~100k docs |
| M9 | Medium | No account suspension / sign-in disable for staff |
| M10 | Medium | Offboarding reconcile cron re-processes every deleted account daily, forever |
| M11 | Medium | No robots/sitemap, no global-error, listing detail has no server metadata |
| L1–L10 | Low | See section Low |

---

## High

### H1 — Production error redaction turns every validation message into "Server Error"
- Evidence: 0 uses of `ConvexError` in `convex/` (`grep -rn ConvexError convex` → 0). All user-facing validation uses `throw new Error("…")`, e.g. inquiries.ts:122 "These dates are unavailable.", calendarFeeds.ts:83 "Please wait a minute between refreshes.", support.ts:71 "Too many requests…". The UI displays `e.message` at 88 call sites (`grep -rn "e.message|err.message|error.message" app components`), e.g. components/calendar-feeds.tsx:47.
- Failure: Convex production deployments redact messages of non-`ConvexError` exceptions thrown from queries/mutations/actions. In prod a traveler who picks booked dates sees "[CONVEX M(inquiries:create)] [Request ID: …] Server Error" instead of "These dates are unavailable." Every guided error path in the product degrades the same way. Dev deployments do not redact, so this is invisible in local testing.
- Fix: add `convex/lib/errors.ts` with `userError(msg) => new ConvexError(msg)` (or `{code,message}`), codemod `throw new Error("` → `throw userError("` for user-facing messages in convex/**, and add a client helper `errorMessage(e)` that reads `e instanceof ConvexError ? e.data : fallback` and use it at the 88 sites. Keep plain `Error` only for internal invariants. 3f6a066 does not solve this either (no `ConvexError` anywhere in its tree) — new work.

### H2 — No security headers, no CSP, no frame protection
- Evidence: next.config.ts:1-15 defines only `experimental` and `images`. No `headers()`, no `poweredByHeader: false`. middleware.ts sets nothing.
- Failure: dashboard pages (inquiry accept/decline, billing checkout buttons, account-type selection) can be framed by any origin → clickjacking. No HSTS, no `nosniff` on app responses, `X-Powered-By: Next.js` disclosed.
- Fix: port 3f6a066:next.config.ts `securityHeaders` + `headers()` + `poweredByHeader:false` verbatim (HSTS, nosniff, X-Frame-Options SAMEORIGIN, Referrer-Policy, Permissions-Policy, COOP). Add `frame-ancestors 'self'` CSP at minimum; a full CSP must allow the Convex cloud/site origins (wss + https), Creem checkout redirect, Rocket Sign UI (`ROCKET_SIGN_UI_URL`), Jumio, the map tile host, and the Better Auth endpoints — enumerate before enabling script-src. Keep Globe's existing image `remotePatterns`; drop `img.clerk.com` after the auth switch.

### H3 — No per-account rate limit on the three outbound-contact paths
- `messages.sendMessage` → `sendListingMessage` (convex/lib/messaging.ts:15-212): auth + block checks, no volume limit; each call schedules `internal.messageEmails.notify` (messaging.ts:210), i.e. an email to the host.
- `inquiries.create` (inquiries.ts:39-186): dedupes only identical listing+dates (inquiries.ts:123-135); any number of listings/date variants allowed; each creates a message + email.
- `housingRequests.create` / `createAgency` (housingRequests.ts:123-175; agency = up to 10 requests per call): no cap on open requests per user. Each request schedules `scanRequest` (housingRequests.ts:394-420), which pages through **all active listings** (`by_status` active, 40/page) and writes `housingRequestMatches` + lead deliveries for every listing in the area.
- Failure: one free account (sign-up is open) can message/inquire on every public listing in a loop and email every host; or create hundreds of housing requests, each a full-inventory scan plus lead notifications to every host in the city. Hosts are the paying side of the marketplace.
- Fix: port 3f6a066:convex/lib/rateLimit.ts (fixed window on a `rateLimits` table, `by_key` index) + schema table + prune cron (3f6a066:convex/crons.ts:16, `internal.maintenance.pruneRateLimits`). Suggested limits: messages 30/hour and 200/day per sender; new conversations 20/day; inquiries 10/day; open housing requests ≤ 5 per user (reject creation beyond), `createAgency` 3/day. Keys must be per account (`msg:${userId}`), never client-supplied ids. The helper is small and dependency-free, so it can be ported as is; alternatively use `@convex-dev/rate-limiter` (sharded, avoids hot rows) — **UNKNOWN** whether npm install is reachable from the deploy pipeline.

### H4 — A third-party domain is hard-coded in transactional email and legal pages
- convex/emails.ts:12 `FROM = process.env.EMAIL_FROM ?? "noreply@furnishfinder.com"`; emails.ts:239-240 (welcome HTML CTAs), :345 (approved CTA), :461 (rejected CTA "Edit & Resubmit" → `https://furnishfinder.com/dashboard/landlord/listings`). `sendListingRejectedEmail` is live: scheduled by listings.ts:858-868 and uses `FROM` without the `EMAIL_FROM` guard the other senders have.
- Also: app/privacy/page.tsx:357, app/cookies/page.tsx:257-260, app/accessibility/page.tsx:194-197, app/referral/page.tsx use `@furnishfinder.com` addresses.
- Failure: a rejected host clicks "Edit & Resubmit" and lands on an unrelated third-party domain (and is asked to sign in there). Privacy requests are mailed to a domain the client does not control. Legal/brand exposure for the client.
- Fix: build all links from `NEXT_PUBLIC_APP_URL` (as messageEmails/supportEmails already do), require `EMAIL_FROM` (return early like `sendNewMessageNotification`, emails.ts:34-38), replace legal-page addresses with a configured support/privacy address. Also: `sendListingApprovedEmail` (emails.ts:117) is never scheduled — `approveListing` (listings.ts:741-813) sends no email; decide whether hosts should be notified on approval. `welcomeEmailHtml` (emails.ts:229) is dead code containing the unverifiable claim "300,000+ furnished rentals" — delete.

### H5 — Clerk coupling: what breaks when moving to Better Auth
Verified coupling points (94 `clerkId`/`clerkDeletedAt` references in convex/, 52 frontend files import `@clerk/*`):
1. `convex/auth.config.ts:4` — provider `domain: CLERK_JWT_ISSUER_DOMAIN`, `applicationID: "convex"`. Must become the Better Auth Convex provider (`@convex-dev/better-auth` `getAuthConfigProvider()` / issuer = `CONVEX_SITE_URL`).
2. Identity key: `users.clerkId` + index `by_clerk_id` (schema.ts:466, :529) hold Clerk user ids; `requireUser`/`findActiveUser` look up by `identity.subject` (lib/auth.ts:10-15). Better Auth subjects differ. Decision needed: keep the column but store the Better Auth user id (least code churn; rename later), and write a one-off migration that remaps existing rows. **UNKNOWN**: whether production has real Clerk users; if yes, Clerk password hashes must be exported (Clerk export) and imported into Better Auth, or users must reset passwords.
3. JWT claims consumed: `identity.email`, `identity.emailVerified` (emailContacts.ts:79-80, :152; reviewInvitations.ts:53-55), `identity.phoneNumber`, `identity.phoneNumberVerified` (users.ts:201-202), raw `iat`/`iss`/`aud==="convex"` parsed from the bearer token (lib/contact-token.ts:5-35). Better Auth's Convex JWT must carry equivalent claims, `aud` "convex", and `iat`. **UNKNOWN** until tested: whether Convex surfaces Better Auth's camelCase `emailVerified`/`phoneNumberVerified` custom claims under the same `identity` field names (Convex maps OIDC `email_verified`/`phone_number_verified`); write a test or `definePayload` emitting the OIDC names.
4. Contact-proof subsystem is Clerk-webhook driven: `convex/clerkContactWebhook.ts` (Svix-verified `/webhooks/clerk-contacts`, http.ts:115), table `clerkContactSnapshots` (schema.ts:443-458), `subjectDeleted()` (lib/auth.ts:3-9) used by every auth check, `accountOffboarding.reconcile` cron (crons.ts:147-152) driven by snapshot `deleted`, `contactHttp.confirm` + `lib/contacts.ts` env `CLERK_CONTACT_MODE`, `CLERK_EMAIL_MODE`, and the dev-issuer guard `.clerk.accounts.dev` (emailContacts.ts:93-97). With Better Auth running inside Convex, replace the webhook with Better Auth database hooks/triggers (user create/update/delete) that write the same snapshot rows in-transaction; delete the Svix receiver. Keep the deleted-subject semantics — they are what blocks deleted accounts.
5. Phone verification relies on Clerk's verified phone (`phoneVerificationSource: v.literal("clerk")`, schema.ts:498). Better Auth needs the `phoneNumber` plugin plus an SMS sender (Twilio/etc.). **UNKNOWN** which SMS provider the client has. Until then, phone contact (`phoneContacts.reveal`, `housingRequests` phone preference) must be gated off.
6. User provisioning: client calls `users.getOrCreate` with client-supplied `clerkId/name/email` (users.ts:21-56). Move provisioning into the Better Auth `onCreate` trigger and take email/name from the auth record (also fixes L1).
7. `app/api/local-preview/route.ts` mints Clerk sign-in tokens; `lib/local-preview.ts` checks `pk_test_`. Rewrite or delete.
8. `middleware.ts` uses `clerkMiddleware`; Next 16 expects `proxy.ts`. Replace with an optimistic cookie check (`getSessionCookie`) redirecting `/dashboard`, `/onboarding`, `/account`, `/billing` to sign-in; real enforcement stays in Convex.
9. `next.config.ts:8` `img.clerk.com` remote pattern; avatars must move to Convex storage or Better Auth `image`.
10. `guidedSearch.interpret` keys actors by `${identity.issuer}|${identity.subject}` (guidedSearch.ts:174-176) — counters reset on switch; harmless.
11. HTTP actions use `Access-Control-Allow-Origin: *` with bearer tokens (files.ts:78-83, contactHttp.ts:5-9, documentFiles.ts:13). Safe only while auth stays bearer-token based; if any Convex HTTP action starts trusting Better Auth cookies, CORS must be pinned to the site origin with credentials. Better Auth's own routes on the Convex router need `trustedOrigins` = site URL.

---

## Medium

**M1 — Anonymous contact form: rate limit keyed on attacker-chosen email.** support.ts:107-140 `submitContact` (also reached via public action `emails.sendContactEmail`, emails.ts:97-110) limits 5/hour per `email` (support.ts:60-71); the email is caller-supplied, so rotating addresses gives unlimited cases, each scheduling `supportEmails.notifyStaff` (support.ts:102) → unlimited staff email. Fix: add a global anonymous cap (e.g. 100/hour across anonymous submissions via the ported `rateLimit(ctx,"contact:anon",…)`), and a Turnstile/hCaptcha token verified in an action before the mutation. Replies to requesters are text-only (supportEmails.ts:41), so no HTML injection.

**M2 — `referrals.applyReferralCode` is unauthenticated.** referrals.ts:48-80: no `getUserIdentity`; takes `code` and any `newUserId`. Anyone can attach any user to any referrer, inflating `signed_up` counts shown in `getReferralStats` and permanently pre-empting the real referrer (the `alreadyReferred` early return, :66-73). Fix: `const user = await requireUser(ctx)`; ignore `newUserId` and use `user._id`; only allow within N days of `user.createdAt`; rate-limit per user. Low-severity companion: `deriveCode` (referrals.ts:5-19) is a 32-bit hash → collisions; `by_referral_code ... .first()` picks an arbitrary referrer. Generate random codes and check uniqueness.

**M3 — Market demand recording trusts a client id.** marketInsights.ts:63-102 `recordSearch` dedupes/limits per `clientId` (a client-generated UUID). Fresh UUIDs bypass the 20/day cap; each call writes `marketSearchLimits` and patches the shared `marketDemandDays` row for scope `all` (lib/market.ts:54-77) → OCC contention on one hot document under load, and poisoned demand numbers published by the public `marketInsights.overview` query. Fix: for anonymous callers, cap globally per day and per city scope, or record only for signed-in users; shard the `all` row (e.g. `all#${hash%8}`) and sum on read.

**M4 — Anonymous geocoding quota is shared with hosts.** geo.ts:307-346 `searchPlaces` (public, no auth) calls `internal.geo.reserve` (geo.ts:143-171): anonymous callers share one bucket (100/hour, `userId: undefined`) and all callers share a 500/day global counter. A script calling `searchPlaces` 500 times blocks `lookupListing` for every host that day (listing location confirmation is a publication prerequisite). Fix: separate counters for anonymous search vs host address lookup; lower anonymous budget; serve city/state autocomplete from a static list for anonymous users.

**M5 — Anonymous AI search can exhaust the global cap.** guidedSearch.ts:121-176 `interpret`: anonymous actor = `page:${clientId}` (client UUID); per-actor limits are bypassed by new UUIDs; global cap 100/day (guidedSearch.ts:63-66) is then exhausted for everyone. Cost is bounded (max_tokens 1600, `max_price`). Fix: require sign-in for AI search, or give anonymous users a separate small global bucket.

**M6 — `deleteListing` scans the whole `savedListings` table.** listings.ts:437-440 uses `.filter(q.eq(q.field("listingId"), …)).collect()` with no index. Cost grows with total saves on the platform; once the table is large the mutation exceeds Convex read limits and hosts cannot delete listings. Fix: use the existing `by_listing` index (used in analytics.ts:95-97) with `.take(500)` batches and schedule continuation.

**M7 — Unbounded admin queries.** listings.ts:873-885 `getAll` = `query("listings").collect()` + `listingPhotos` per row; users.ts:279-292 `getAll` = `query("users").collect()` and returns full user docs (email, phone, clerkId) to the browser. Both are reactive subscriptions used by app/dashboard/admin/page.tsx:16, admin/reports/page.tsx:49-53, admin/listings/page.tsx:57. They will exceed read limits at a few thousand rows and re-run on every listing/user write. Fix: paginated, projected queries (adminAccounts.list already shows the pattern, adminAccounts.ts:23-60).

**M8 — Owner analytics can read ~100k documents.** analytics.ts:79-112 `ownerPerformance`: up to 50 listings × (1001 conversations + 1001 saves) per call. A host with a handful of popular listings exceeds per-transaction read limits and the dashboard errors. Fix: read counts from the existing `listingPerformance` aggregates (listingPerformance.ts) instead of counting rows.

**M9 — No account suspension.** No `suspended` field or sign-in block exists (`grep -rni suspend convex` → none). Staff tools are listing `moderationHold` (support.ts:523) and `contactReviewHolds` (lib/contactReview.ts:4-11), which only block messaging. A spammer can still create listings, housing requests, reviews and support cases. Fix: port the concept from 3f6a066:convex/admin.ts:190-240 (`suspendUser`, `suspendAndDeactivate`, audit row), adapted to Globe: check it inside `findActiveUser` (lib/auth.ts:16-25) so every `requireUser` path blocks, and call `internal.publication.reconcileOwner` (as `offboardNativeUser` does, lib/accountOffboarding.ts:13) to unpublish listings. With Better Auth, also revoke sessions (admin plugin `banUser`).

**M10 — Offboarding reconcile write amplification.** accountOffboarding.ts:27-48 (cron every 24h, crons.ts:147-152) pages all `clerkContactSnapshots` with `deleted=true` and calls `offboardNativeUser(..., repair=true)`, which schedules two jobs per account every day (lib/accountOffboarding.ts:13-20) even when already offboarded. Cost grows linearly forever. Fix: store `reconciledAt` and skip rows already repaired after `eventAt`. Will be rewritten anyway during H5.

**M11 — SEO and error surfaces.** No `app/robots.ts`, `app/sitemap.ts`, or `app/global-error.tsx`. app/listings/[id]/page.tsx and app/search/page.tsx are `"use client"`, so listing pages have no per-listing `<title>`/OG metadata. app/error.tsx:20 renders raw `error.message`. Fix: port 3f6a066:app/robots.ts, app/sitemap.ts (route list must be adapted — 3f6a066 lists `/waitlist`, `/how-it-works`, `/dev` which Globe does not have; disallow `/dashboard`, `/onboarding`, `/account`, `/billing`, `/local-preview`, `/api/`), 3f6a066:app/global-error.tsx; add a server `generateMetadata` wrapper for `/listings/[id]` using `ConvexHttpClient` + `api.listings.getById`; show a generic message in error.tsx.

---

## Low

- **L1** `users.getOrCreate` (users.ts:21-56) writes client-supplied `name`/`email` with no length limit or verification. `users.email` is then used as the Creem customer email (payments.ts:261, creem.ts:73), the listing-review email recipient (accountOffboarding.ts:50-56 → emails.ts:384-396, no proof check unlike message emails), and support report contact (support.ts:216-221). Message/lead emails are safe because they require the verified contact proof. Fix: take email/name from the auth identity (Better Auth trigger, H5.6).
- **L2** `users.updateProfile` (users.ts:103-173) has no length limits on `bio`, `displayName`, `occupation`, `company`, `petInfo`, `hometown` (rendered publicly via `getPublicProfile`/`travelerProfile`). React escapes output, so no XSS; risk is storage abuse and impersonation names ("Globe Support"). Fix: cap lengths, reserve names.
- **L3** `listings.create`/`update` (listings.ts:47-186) have no max length on `title`/`description`/`address`, and no role check at creation (tenants can create drafts; publication readiness blocks non-landlords, lib/publication.ts:79). Fix: length caps; require landlord role or pending account type.
- **L4** Public `name` exposure: `users.getPublicProfile` (users.ts:310) and `listings.getById` landlord block (listings.ts:492) return the full `name` from the auth provider. Travelers are reduced to first name (reviews.ts:871-874) but hosts are not. Product decision; FurnishedFinder-class sites typically show first name + initial.
- **L5** middleware.ts protects only `/dashboard(.*)` and `/onboarding(.*)`; `/account`, `/billing` render client-side then fail in Convex. UX only (data is server-authorized). Next 16 renamed middleware to `proxy.ts` (3f6a066 uses proxy.ts).
- **L6** `adminAccounts.list` (adminAccounts.ts:45-60) applies `search` after pagination, so search only filters the current 20-row page. Use a search index on users.
- **L7** Legacy `listings.search` (listings.ts:501-616) throws "Please narrow your search by city." once >500 active listings exist and no city is given. Current search page uses `search.listings` (bounded with `maximumRowsRead: 100`, search.ts:257-261); confirm no remaining callers, then delete.
- **L8** `incrementViews` (listings.ts:735-739) is a public no-op kept for old clients — remove when no callers.
- **L9** Jumio OAuth access token cached in a DB table (identity.ts:185-200). Short-lived, internal-only; acceptable, note for secrets inventory.
- **L10** Pending booking inquiries never expire (no cron in crons.ts for `bookingInquiries` pending → expired). `respond` rejects past move-in dates (inquiries.ts:275-279), so no double-booking, but inboxes accumulate stale "pending" items. Add an expiry sweep.
- **L11** `savedSearches.save` (savedSearches.ts:35-53) has no per-user cap; with `emailAlerts` each one adds alert scanning work. Cap at ~25.

---

## Verified OK (no action)

- Webhook signatures: Creem HMAC-SHA256, constant-time compare, 256 KB cap, idempotency table (http.ts:19-41, :42-107; payments.ts:74-100). Clerk contacts and Resend inbound use Svix verification (`verifyEmailWebhook`, clerkContactWebhook.ts:49; emailIngress.ts:16-23). Next.js `/api/webhooks/creem` only forwards raw body + signature to Convex (route.ts), verification happens in one place.
- Billing binding: payments bound to a server-created `requestId` (payments.ts:264-290; billingWebhook.ts:100, :232, :353-371), not to webhook metadata alone; listing boosts re-check `landlordId` (billingWebhook.ts:272).
- SSRF: calendar import restricts to Airbnb/Vrbo hosts, https:443, `.ics`, re-validates every redirect manually, 10 s timeout, byte cap (lib/calendar/links.ts:15-43, lib/calendar/fetch.ts:5-60). Other outbound fetches use fixed hosts (Creem, Geoapify/Census, Jumio, Rocket, Steadily, Convex AI gateway) with `redirect: "error"` and timeouts.
- Uploads: photo/profile/document HTTP actions require auth, enforce per-hour counts, content-type + size caps (files.ts:39-140); documents stored encrypted, served as `attachment` with `nosniff` (documentFiles.ts:13-18, :113-132).
- Booking consistency: acceptance re-checks availability and inserts the `availabilityBlocks` row in the same transaction (inquiries.ts:286-306); change requests are revision-checked (`requireCurrentBooking`, bookings.ts:283-284) and dates re-validated (lib/bookings.ts:57-100).
- PII in public queries: listing detail/card projections blank `address`/`zip` (lib/publicListingDetail.ts:13-14; listings.ts:668, :729); no public query returns email, phone or clerkId; traveler data gated by `canReadTraveler` (reviews.ts:866, users.ts:303-304); phone reveal is rate-limited per day (phoneContacts.ts:124-160).
- Email HTML: all interpolations in HTML templates go through `escapeHtml` (emails.ts:476-483); support and welcome mails are plain text.
- Crons: all backfills are cursor-paged and self-terminate via `dataMigrations.complete` (e.g. inbox.ts:130-158); cleanup jobs delete in batches of 100 with continuation.

---

## 3f6a066 helpers — port decisions

- **convex/lib/rateLimit.ts — PORT.** 20 lines, no dependencies, needs `rateLimits` table (`key`, `windowStart`, `count`; indexes `by_key`, `by_window`) as in 3f6a066:convex/schema.ts:514-520, plus a prune cron. Use only per-account or server-derived keys. For global keys prefer sharding or `@convex-dev/rate-limiter` to avoid single-row contention.
- **convex/lib/auth.ts — DO NOT PORT as a replacement.** Globe's version is stricter (deleted-subject checks via `subjectDeleted`, `assertSubjectActive`). 3f6a066's relies on a `suspended` field Globe lacks. Port only ideas: `requireAdmin` and `requireListingOwner` wrappers (Globe repeats these inline ~20 times), and the suspension check (M9) added inside Globe's `findActiveUser`.
- **3f6a066:next.config.ts security headers — PORT** (H2). Its long-cache rule for static extensions is fine; its extra image hosts (mux, r2.dev, imagedelivery) are not used by Globe — do not copy.
- **3f6a066:app/robots.ts, sitemap.ts, global-error.tsx — PORT with route list adapted** (M11).
- **3f6a066:convex/admin.ts suspension — PORT the behaviour, not the code** (M9).

## Recommended fix order
1. H1 (ConvexError) and H4 (domain) — small, mechanical, user-visible.
2. H2 headers, M11 robots/sitemap/global-error.
3. Rate limiting (H3, M1–M5) on the ported helper.
4. H5 Better Auth migration, folding in L1 (server-side provisioning), M9 (ban/suspend), M10 (offboarding rewrite).
5. Scale items M6–M8, then Low items.
