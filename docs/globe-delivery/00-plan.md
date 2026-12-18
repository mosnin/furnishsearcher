# 00 - Globe delivery plan

Branch `claude/kind-bell-7si9ym`, tree = Globe (`codex/furnished-finder-parity` @ `2c35c62`). This plan is built from reports 01-05 in this folder plus a critic pass that re-checked their claims against source (section 1). It is the execution order for the goal:

> Deliver Globe with Globe's premium UI (visually inspected and cleaned up), plus every feature from the earlier work (`3f6a066`) that Globe lacks, rebuilt in Globe's design on Globe's backend, with Clerk replaced by Better Auth, verified by typecheck, tests, production build and screenshots.

Non-negotiables for every phase:
- Globe's UI is the design source. Nothing from `3f6a066` UI, tokens or `app/dev/gallery` is copied. New screens follow `01-design-language.md` section 14 checklist.
- Globe's backend modules stay. `3f6a066` code is a logic reference only (`git show 3f6a066:<path>`).
- No commit lands with `npx tsc --noEmit` failing or with a test count below the running baseline (section 7 explains the baseline arithmetic for deleted Clerk suites).

---

## 1. Critic findings on reports 01-05

### 1.1 Unknowns in the reports, now resolved by reading source

| Report claim | Finding | Evidence |
|---|---|---|
| 03 row 10: anonymous housing-request path is UNKNOWN (Turnstile placement) | There is none. `create` calls `requireUser`. Turnstile is not needed there; per-account limits are (04 H3). | `convex/housingRequests.ts:126-130` |
| 03 row 15 / 03 section 6: whether `applyAccountRole` writes an audit record is UNKNOWN | It does not. No `insert` in `convex/lib/accountRoles.ts` or `convex/adminAccounts.ts`. Role changes are unaudited. | grep `insert` in both files: 0 hits |
| 03 section 2.3 / 6: whether booking events render in message threads is UNKNOWN | They do not. `convex/threadContext.ts` has no `bookingEvents` reference, and `app/dashboard/messages/page.tsx` / `components/conversation-details.tsx` do not call `api.bookings.*`. | grep |
| 03 section 2.10: whether media edits trigger re-approval is UNKNOWN | Content edits do: `listings.update` sets `approvalStatus: "pending"`, `status: "pending"` when any patched field changes, except when `photos` is accompanied by `photoAssets` (`convex/listings.ts:308-334`). A new video must follow the same rule or be explicitly exempted (decision D7). | `convex/listings.ts:308-334` |
| 05: Next version | 16.4.3 installed (`node_modules/next/package.json`). The dev-server security advisory notice is unchecked. | |

### 1.2 Claims that are wrong or stale

1. **03 Group A owns `components/search-bar.tsx`**, and 03 section 2.1 step 7 routes free text through it. 01 section 13 item 18 says it is dead. Source agrees with 01: no file imports `search-bar` or `SearchBar`. Intent entry belongs in `components/public-experience/search-pill.tsx` only. `search-bar.tsx` is deleted in Phase 3 (V).
2. **03 section 3 says Globe has its own `components/how-it-works.tsx`.** It exists but has zero importers (01 item 18). It is dead, not a Globe feature.
3. **03 section 5 says H (platform hardening) lands first, including removal of root `force-dynamic`.** That ordering is unsafe. `app/layout.tsx:12` `force-dynamic` currently shields static prerender from `ClerkProvider` (`app/providers.tsx`) and from 8 `useSearchParams` users, one of which has no Suspense boundary (`app/dashboard/messages/page.tsx`) and one of which is in the global header (`components/public-experience/search-pill.tsx`). Removing it before the Better Auth swap and before Suspense boundaries exist is likely to break `next build`. Likely, not verified: no baseline build has been run (see 1.4). It moves to Phase 2 area F after Phase 1.
4. **Counts of Clerk coupling disagree:** 02 says 207 files mention clerk (59 scripts, 44 tests), 03 says 82 files, 04 says 52 frontend files import `@clerk/*` and 94 `clerkId`/`clerkDeletedAt` refs in `convex/`. They measure different things. Phase 1 uses 02's per-file inventory (section 2 of 02) as the checklist and the final grep as the gate.

### 1.3 Contradictions between reports, and the ruling

| # | 02 (auth plan) says | 04 (audit) says | Ruling |
|---|---|---|---|
| C1 | Add `users.authUserId` + `by_auth_user_id`; keep `clerkId` optional as legacy | H5.2: keep `clerkId` column but store the Better Auth id in it | **02.** Reusing `clerkId` destroys the legacy key that M1/M2 linking needs and makes a migration state ambiguous. |
| C2 | Do **not** create app rows in `user.onCreate`; `ensureCurrent` creates them after email verification | H5.6: move provisioning into the `onCreate` trigger | **02.** A trigger runs before the email is proven and cannot run the verified-email linking rule. L1 (client-supplied email) is still fixed, because `ensureCurrent` takes no args. |
| C3 | Do not use the Better Auth `admin` plugin; suspension deletes session rows via the component adapter | M9: "revoke sessions (admin plugin `banUser`)" | **02.** One role store (`users.role`). Session deletion via `components.betterAuth.adapter.deleteMany` was verified in 02's scratch test. |
| C4 | Delete `clerkContactSnapshots` usage after the legacy window; proofs read from the component `user` row | H5.4: triggers "write the same snapshot rows in-transaction" | **02.** Same database, so no snapshot cache is needed. Keep the table read-only during the legacy window only for tombstone checks. |
| C5 | Proof flags read server-side from the component row (`getAuthUser`) | H5.3: UNKNOWN whether camelCase `emailVerified` claims surface in `identity` | **02** sidesteps the claim-mapping question. Rule for implementers: no new code reads `identity.emailVerified` / `identity.phoneNumberVerified`; existing reads (`emailContacts.ts:79-80,152`, `reviewInvitations.ts:53-55`, `users.ts:201-202`, `rocketSignData.ts:49-86`) all move to `authUser`. |
| C6 | Email OTP primary; password optional | H5.2: Clerk password hashes must be exported or users reset | Not a conflict once OTP is primary: legacy users sign in by code to their verified email and are linked. Password import is not needed. |
| C7 | 03 row 18: suspension enforcement "in `requireUser`" | 04 M9: "inside `findActiveUser`" | **Both, via one helper** owned by Phase 1: `isAccountBlocked(u) = isOffboarded(u) \|\| u.suspendedAt !== undefined`, used by `isActiveDoc`, `findActiveUser`, `requireUser` and `lib/publication.ts`. Suspended hosts' listings unpublish through the existing `publication.reconcileOwner` path. |
| C8 | 05 asks whether the dashboard system font is intentional | 01 rule 1: two surfaces, two densities, by design | **01.** Dashboard keeps the system stack at 13px. Not a cleanup item. |
| C9 | 03 Turnstile on sign-up "through Better Auth captcha plugin" | 02 never configures a captcha | **Add it in Phase 1.** `better-auth@1.7.30` ships `plugins/captcha` with provider `cloudflare-turnstile` (checked in the unpacked package). Enable only when `TURNSTILE_SECRET_KEY` is set; endpoints `/sign-up/*`, `/email-otp/send-verification-otp`. |

### 1.4 Requirements no report covered

1. **Production build baseline.** No report ran `npm run build`. 05 ran `next dev` only. The build is a delivery gate, so Phase 0 must record its baseline result. If it fails for sandbox reasons (network), that must be known before Phase 1.
2. **Lint gate.** `package.json` `lint` is `next lint`. Next 16 removed `next lint`, and there is no `eslint.config.*` in the repo. Lint stays out of the gates. The final report must say so; it is not a silent omission.
3. **ConvexError (04 H1)** is the highest-impact user-visible defect in the audit and is absent from 03's port list and groups. It is cross-cutting (all `convex/**` plus 88 UI call sites), so it cannot be split across parallel owners. It goes into Phase 1B.
4. **Third-party domain in email and legal pages (04 H4, 05 content H)** is not in 03's groups. `convex/emails.ts` goes to area E; legal pages to area F.
5. **04 M2-M6, M8, M10, L1-L11** are not in 03's groups. Each is assigned below (M10 and L1 fall out of Phase 1).
6. **Old routes 03 did not map:** `3f6a066:app/referral/join` (referral attribution through sign-up), `app/dashboard/settings` (notification preferences), `app/global-error.tsx` (04 M11). Referral attribution must survive the auth swap. The `?ref=` code must be carried through `AuthForm` into `ensureCurrent`, which then applies it server-side. That also fixes M2 by deleting the unauthenticated `applyReferralCode` path.
7. **Data-state screenshots.** 05 could not see any page with data, because Convex and Better Auth cannot run here. "Verified by screenshots" is not achievable for data screens without a harness. Phase 4 adds a dev-only fixture harness (section 6). If that is not feasible, the final report must list data screens as not visually verified. They must not be reported as verified.
8. **Email delivery is now on the sign-in critical path.** Clerk sent its own codes. With Better Auth, no one can sign in in production unless Resend (`RESEND_API_KEY`, verified sending domain, `AUTH_EMAIL_FROM`) works. 02 lists the vars but not the launch dependency.
9. **Next 16.4.3 security advisory** printed by `next dev` (05). No report checked which advisory it is or whether a patched 16.x exists. Phase 0 checks it.
10. **Generated Convex types.** Codegen cannot run here (02 R3). Every new Convex module needs a hand edit of `convex/_generated/api.d.ts` (it lists modules explicitly, lines 11-152; components at 315-318). That must be done once, centrally, or parallel owners will all edit the same file.

### 1.5 Risky assumptions in the auth plan (02)

- **A1. The real JWT-to-identity mapping is untested.** The scratch tests used `t.withIdentity({ subject, sessionId })`, which injects claims directly. Whether a real Better Auth JWT surfaces `sessionId` as `identity.sessionId` in Convex was not exercised end to end. `safeGetAuthUser` depends on it. It is the package's own design, so it is probably fine, but it is unverified until a real deployment runs. Phase 1 acceptance therefore needs an operator smoke on a real deployment (P-OP1).
- **A2. Module-load env tolerance.** `registerRoutes` calls `createAuth` at import, and convex-test imports every module, including `http.ts`. `createAuth` must not throw on missing env. Likewise `lib/auth-server.ts` (`convexBetterAuthNextJs` rejects a `.convex.cloud` site URL) must not run at import during `next build` with placeholder env, or the build gate fails. Both need lazy initialization and a test.
- **A3. SMS gap combined with Option A causes a product regression.** With no SMS provider, the phoneNumber plugin is off. If legacy phone proofs are revoked at cutover (02's default, Option A), every host loses listing phone display on day one. This is a client decision (D2), not an engineering default.
- **A4. `requireUser` does not validate sessions.** A revoked session keeps read access until the JWT expires (up to 15 minutes) unless the account is offboarded or suspended. This is acceptable only if the client accepts it (D4).
- **A5. Production user base unknown (02 R1).** Path S or L cannot be chosen here. Code ships Path L capable (`authUserId` + `legacyVerifiedEmail` linking), because that is safe either way.
- **A6. Triggers fire only on writes through Better Auth's adapter (02 R8).** One stray `components.betterAuth.adapter.updateOne` in app code silently skips proof revocation. This becomes a grep gate in Phase 1.
- **A7. Email canonicalization (02 R7).** Better Auth lowercases; `lib/email-contact.ts` `canonicalEmail` may do more. All linking compares `canonicalEmail(authUser.email)`. A unit test must cover plus-addressing and mixed case.

---

## 2. Decisions the client must make (blocking where marked)

| ID | Decision | Default if no answer | Blocks |
|---|---|---|---|
| D1 | Does production have real Clerk users? (Path S or L, 02 section 6) | Ship Path L code; operator runs M0 count | Phase 1 cutover only |
| D2 | SMS provider for phone verification, and legacy proof policy (02 5.2 Option A or B) | Phone plugin off; **Option B** (honor legacy proofs to expiry) so phone display does not vanish at cutover. This deliberately differs from 02's default. | Phone UI copy |
| D3 | Google sign-in on or off | Off until `GOOGLE_CLIENT_ID/SECRET` are set | none |
| D4 | Immediate session revocation everywhere (`requireUser` checks session) or 15-minute window | 15-minute window plus a block flag checked on every call | none |
| D5 | Legal entity name, support/privacy mailbox, actual third-party processors (05 content H) | Replace `furnishfinder.com` with `NEXT_PUBLIC_SUPPORT_EMAIL` / `NEXT_PUBLIC_PRIVACY_EMAIL`; remove unverifiable processor names; mark the entity name TODO in copy review | Legal pages sign-off |
| D6 | Referral reward ("1 month of Pro free") is implemented or removed | Remove the claim | none |
| D7 | Does a new or changed listing video require re-approval? | Yes, same as content edits | Area G |
| D8 | Should anonymous AI search be allowed (04 M5)? | Signed-in only | none |
| D9 | Counsel review of the 5 ported legal pages and the terms additions | Ship as clearly marked drafts; do not link them from the footer until approved | Launch |

---

## 3. Phase 0 - Baseline (single owner, about half a day)

Do:
- Record `npx tsc --noEmit` (clean) and `npx vitest run` (506 passing, 50 files).
- Run `npm run build` with the same placeholder env 05 used. Record pass or fail and the first error.
- Record the Clerk grep count: `grep -rln "@clerk\|clerkId\|CLERK_\|clerkDeletedAt\|getByClerkId" app components lib convex tests | wc -l`.
- Identify the advisory behind the Next 16.4.3 notice. If a patched 16.x exists, schedule the bump for Phase 1B (the package owner).
- Save `05`'s screenshot script (`/tmp/claude-0/s/642927611377/scratchpad/qa/shot.cjs`) into `scripts/qa/shot.cjs`, so Phase 3 and 4 can re-run it. Scratch files can be lost.

Acceptance: an appendix in this file holds the four numbers or results and the advisory ID. The screenshot script is in the repo.

---

## 4. Phase 1 - Better Auth migration and foundation (single owner, sequential)

One owner, because auth touches 33+ frontend files, `convex/lib/auth.ts`, the schema, the providers and the shells. Nobody else edits code until 1A and 1B are merged.

### 1A. Better Auth (follow 02 section 9 steps 1-10, with these amendments)

Amendments to 02:
- Add `users.suspendedAt?: number`, `suspendedReason?: string`, and the helper `isAccountBlocked` (C7). Use it in `isActiveDoc`, `findActiveUser`, `requireUser` and `lib/publication.ts`. Export `revokeAuthSessions(ctx, user)`, which loops `components.betterAuth.adapter.deleteMany` on `continueCursor`. Area E calls it.
- Add the captcha plugin (C9), conditional on `TURNSTILE_SECRET_KEY`. `AuthForm` renders the Turnstile widget only when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set. Phase 1 creates `components/turnstile.tsx` (lazy-loads `challenges.cloudflare.com`, renders nothing when unset) and area F reuses it.
- Referral: `AuthForm` reads `?ref=` (and `/referral/join?ref=`, a new tiny route that stores the code and redirects to `/sign-up`). `ensureCurrent({ referralCode? })` applies it server-side for the caller only, within N days of creation. Delete `referrals.applyReferralCode` (04 M2).
- Rewrite `accountOffboarding.reconcile` to skip already-reconciled rows (04 M10), or remove it with the Clerk snapshot path.
- Lazy env initialization for `createAuth` and `lib/auth-server.ts` (A2), with a test that imports `convex/http.ts` with no env set.
- Keep `force-dynamic` in `app/layout.tsx` during Phase 1 (1.2 item 3).
- Auth UI in Globe design only: `AuthFrame`, `Modal className="w-auth-dialog"`, `ds-field`/`ds-input`, `ds-button--primary w-full`, `ds-button--secondary` for social, a `#e8e8ed` divider (01 section 8). The dashboard `UserButton` becomes a Base UI `Menu` avatar (`.ds-menu`). Remove the `.cl-*` selectors from `experience.css:34`.

Owned files (1A): everything in 02 section 2 and section 3, which includes `convex/schema.ts`, `convex/lib/auth.ts`, `convex/users.ts`, `convex/auth*.ts`, `convex/authMigration.ts`, `convex/authEmails.ts`, `convex/http.ts`, `convex/convex.config.ts`, `convex/emailContacts.ts`, `convex/reviewInvitations.ts`, `convex/lib/reviewInvitations.ts`, `convex/rocketSignData.ts`, `convex/payments.ts` (Clerk lookups only), `convex/accountOffboarding.ts`, `convex/lib/accountOffboarding.ts`, `convex/lib/publication.ts`, `convex/lib/accountRoles.ts`, `convex/lib/messageAccess.ts`, `lib/contact-verification.ts`, `lib/email-contact.ts`, `app/providers.tsx`, `proxy.ts` (replaces `middleware.ts`), `app/(auth)/**`, `app/api/auth/**`, `app/api/local-preview/**`, `app/local-preview/**`, `lib/local-preview.ts`, `lib/auth-client.ts`, `lib/auth-server.ts`, `components/auth/**`, `components/auth-frame.tsx`, `components/turnstile.tsx`, `components/public-experience/auth-context.tsx`, `components/public-experience/account-state.tsx`, `components/phone-verify-dialog.tsx`, `components/message-email-settings.tsx`, `app/account/security/**`, `app/referral/join/**`, the 33 `getByClerkId` files and 6 `getToken` files (call-site edits only), `tests/**` (codemod plus rewritten suites), `.env.example`, `next.config.ts` (removing `img.clerk.com` only after avatars are handled), `docs/auth.md`.

Acceptance 1A:
- `grep -rni "@clerk" app components lib convex` returns 0. `grep -rni clerk app components lib convex tests` matches only `convex/authMigration.ts`, the legacy tombstone in `convex/lib/auth.ts`, and schema legacy fields.
- `grep -rn "components.betterAuth.adapter.\(update\|create\|delete\)" convex --include=*.ts` matches only `revokeAuthSessions` and tests (A6).
- `grep -rn "role: \"admin\"" convex` shows no write path except `applyAccountRole` by an existing admin.
- No new code reads `identity.emailVerified` or `identity.phoneNumberVerified` (C5).
- Every test in 02 section 7's minimum list exists and passes. A trigger test exists, `ensureCurrent` refuses an unverified email, and there are linking tests for single, admin, ambiguous, offboarded, already-linked and different-email cases. Referral apply is self-only. `isAccountBlocked` covers suspension. Lazy env import is tested.
- `tsc` is clean. Vitest count >= 506 minus deleted Clerk suites (listed by name and count in the PR) plus new tests.
- `npm run build` passes, or fails identically to the Phase 0 baseline for a sandbox-only reason that is documented.
- Screenshots at 390 and 1440 of `/sign-in`, `/sign-up`, the auth modal opened from `/search`'s save heart, the code step, the error states (wrong code, expired code, rate-limited, rendered with a stubbed client), the dashboard avatar menu and `/account/security`. They are inspected against 01 section 8.
- Operator smoke on a real deployment (P-OP1): sign up by code, sign in, link one legacy account, delete an account, suspend and revoke. This cannot run in this sandbox. It is listed as pending, not passed.

### 1B. Foundation for parallel work (same owner, immediately after 1A)

This step pre-creates every shared hotspot, so Phase 2 owners never edit them.

- **Errors (04 H1).** Add `convex/lib/errors.ts` `userError()` (ConvexError) and `lib/errors.ts` `errorMessage(e)`. Codemod user-facing `throw new Error("` in `convex/**` and switch the 88 `e.message` UI sites to `errorMessage(e)`. Internal invariants stay `Error`. Test: a mutation's user error message survives (`ConvexError.data`).
- **Packages.** One install: `ably`, `@mux/mux-node`, `@mux/mux-player-react`, plus the Next patch from Phase 0 if one exists. Phase 2 owners do not touch `package.json` or the lockfile.
- **Schema.** Merge every new table and field now, all optional, each defined in a `convex/validators/<domain>.ts` file that the area owns afterwards:
  - `rateLimits`: key, windowStart, count; `by_key`, `by_window`.
  - `auditLog`: actorId, action, targetType, targetId, detail, createdAt; `by_created`, `by_target`.
  - `notifications`: userId, kind, title, body, href, read, createdAt; `by_user_read_created`.
  - `waitlist`.
  - `listingVideos`.
  - `listings.tags`, `listings.searchText`, and searchIndex `search_text` (filter `status`, `searchState`, `propertyType`).
  - `bookingInquiries`: `expiresAt`, `origin` (`"offer"`), `offerMonthlyRateCents`, offered dates; index `by_status_created`.
  - `listingDetails.checkInInstructions`, `listingDetails.cancellationPolicy`.
  - Listing iCal export token (field or table).
  After this step, `convex/schema.ts` does not change in Phase 2. Shape changes go in the owner's validator file.
- **Status union.** Add `offered` and `expired` to `convex/validators/bookings.ts`, plus the event actions. Fix every resulting `tsc` error now (known: `travelerDashboard.ts`, `threadContext.ts`, `analytics.ts`, `reviews.ts`, `lib/bookings.ts`, `inquiries.ts`) with the behaviour they had before (no new paths).
- **Stub modules**, each exporting typed no-op or `throw userError("Not available yet")` functions with the final signatures in section 5: `convex/lib/rateLimit.ts` (ported working, 20 lines, from `3f6a066`), `convex/lib/audit.ts` (working), `convex/lib/notify.ts` (working insert), `convex/notifications.ts`, `convex/admin.ts`, `convex/waitlist.ts`, `convex/media.ts`, `convex/realtime.ts`, `convex/maintenance.ts` (`pruneRateLimits`).
- **Generated types.** Hand-edit `convex/_generated/api.d.ts` once for all new modules and the `betterAuth` component (02 R3). Phase 2 owners do not touch `_generated`.
- **crons and http.** Add every Phase 2 entry pointing at stubs: `inquiries.expireStale` (15 min), `maintenance.pruneRateLimits`, `/mux/webhook`, `/ical/:token.ics`. After this, `crons.ts` and `http.ts` are frozen for Phase 2.

Acceptance 1B: `tsc` clean. Tests pass (count recorded). A ConvexError round-trip test exists. Grepping `convex/**` for `throw new Error("` with user-facing text shows only documented internal invariants. `schema.ts`, `crons.ts`, `http.ts`, `_generated/*` and `package.json` are tagged as frozen in the PR description.

---

## 5. Phase 2 and Phase 3 - parallel areas with strict ownership

Each area owns its files for **both** Phase 2 (features) and Phase 3 (visual cleanup and micro-interactions of its own screens). Phase 3 for an area can start as soon as its Phase 2 work is merged. A file appears in exactly one list. A path not listed belongs to V (design system) if it is under `components/ui-system/`, `components/ui/` or `components/public-experience/{experience.css,motion.tsx}`, and is frozen otherwise. Any need outside one's own list goes to the owner as a request, not as an edit.

**Cross-area contracts (fixed now, so no area waits on another's design):**
- `notify(ctx, { userId, kind, title, body, href })` in `convex/lib/notify.ts`, done in 1B. Each area calls it from its own files.
- `rateLimit(ctx, key, { max, windowMs })` in `convex/lib/rateLimit.ts`, done in 1B. Keys are always server-derived (`msg:${userId}`), never client ids.
- `audit(ctx, { actorId, action, targetType, targetId, detail })` in `convex/lib/audit.ts`, done in 1B.
- `revokeAuthSessions(ctx, user)` and `isAccountBlocked(u)` from Phase 1.
- Component handoffs (owner builds, mounter adds one import and one JSX line):
  - A builds `components/listing-tag-picker.tsx`, self-saving through `listings.setTags`. G mounts it.
  - B builds `components/listing-stay-policy-fields.tsx`. G mounts it.
  - B builds `components/send-offer-button.tsx`. C mounts it in `conversation-details.tsx`.
  - G builds `components/listing-video.tsx` (lazy player). F2 mounts it.
  - D builds `components/notification-bell.tsx`, mounted by D in its own shell files.
- Navigation entries, fixed now and added by D in `navigation.ts`: Admin gets Bookings, Waitlist and Audit log. Landlord gets Calendar. All roles get Notifications. "Component library" shows only for admin or in development (05).

### Area A - Discovery and search (03 section 2.1; 05 /search, /search/guided, home)
Owns:
- **Libraries:** `lib/taxonomy.ts` (new), `lib/intent.ts` (new), `lib/search.ts`, `lib/search-options.ts`, `lib/guided-search.ts`, `lib/locations.ts`, `lib/recommendations.ts`.
- **Convex:** `convex/validators/search.ts`, `convex/search.ts`, `convex/lib/search.ts`, `convex/guidedSearch.ts`, `convex/recommendations.ts`, `convex/listings.ts`, `convex/lib/geo.ts`.
- **Pages:** `app/page.tsx`, `app/search/**`.
- **Components:** `components/{hero,featured-listings,top-cities,listing-card,listing-filters,applied-search-summary,save-search-button,leaflet-map,leaflet-map-inner,map-view,location-search,use-rental-search}.tsx`, `components/public-experience/{search-pill,save-rental-button}.tsx`, `components/listing-tag-picker.tsx` (new).
- **CSS:** `components/public-experience/search.css` (new, imported by `app/search/layout.tsx`).
- **Tests:** `tests/{intent,taxonomy,search,search-render,guided-search,recommendations,geospatial-order,map-eligibility,saved-listings}.test.ts`.

Phase 2:
- **Search features:** taxonomy and intent port (03 2.1 steps 1-5 and 7), with intent entry in `search-pill.tsx`. Add `listings.setTags`, `searchText` maintenance in `create`/`update`, and a bounded backfill.
- **Abuse limits:** M5 (AI search signed-in only, per D8). 04 L3 length caps in `listings.create`/`update`.
- **Listings backend fixes:** M6 (`deleteListing` via the `by_listing` index, batched). Delete `listings.getAll`, `listings.search` (L7) and `incrementViews` (L8) once E has removed their callers. Approve and reject in `listings.ts` call `audit()` and `notify()`, and the rejection keeps scheduling E's fixed email.

Phase 3:
- 05 /search fixes: the map button overlapping the zoom control (H), neutral skeleton colour, filter pill height, mobile map placement, H1. 05 /search/guided fixes: price slider styling (H; slider CSS lives in V's `experience.css`, so A requests it and puts layout CSS in `search.css`), the duplicate wordmark, native controls replaced with Globe controls, the footer, and the copy.
- Map pins restyled (01 13 #2).
- Card photo zoom (01 section 12). Reveal on load-more. `NumberPop` on the result count.
- Phosphor in place of lucide in owned files.

Acceptance:
- `parseIntent("rustic winter cabin in Arizona")` yields state AZ, type Cabin and tags rustic and winter. This is tested, and it works with AI disabled.
- `/search?text=…&tags=…` round-trips through the URL.
- The search_text index path is tested in convex-test.
- 1440 and 390 screenshots of `/`, `/search` and `/search/guided` show none of 05's H or M items for these routes.

### Area B - Booking lifecycle and host calendar (03 2.2, 7d; 04 L10)
Owns:
- **Convex modules:** `convex/inquiries.ts`, `convex/bookings.ts`, `convex/lib/bookings.ts`, `convex/bookingEmails.ts`, `convex/availability.ts`, `convex/calendarFeeds.ts`, `convex/travelerDashboard.ts`, `convex/threadContext.ts`, `convex/ownerTasks.ts`, `convex/responsiveness.ts`.
- **Validators and libs:** `convex/validators/{bookings,listingDetails}.ts`, `lib/stays.ts`, `lib/listing-details.ts`.
- **Components:** `components/{booking-inquiry,availability-calendar,calendar-feeds,listing-stay-policy-fields,send-offer-button,rental-steps,traveler-next-steps,owner-next-steps,response-rate-panel}.tsx`.
- **Pages:** `app/dashboard/inquiries/**`, `app/dashboard/landlord/requests/**`, `app/dashboard/landlord/calendar/**` (new), `app/dashboard/landlord/listings/[id]/availability/**`, `app/listings/[id]/request/**`, `app/account/stays/**`.
- **Tests:** `tests/{bookings,inquiries,stays,owner-tasks,traveler-dashboard,responsiveness,thread-context,calendar-import,calendar-sync}.test.ts`.

Phase 2:
- **Offers:** special offers (`inquiries.sendOffer`, `respondToOffer`).
- **Expiry:** `expireStale`, which counts as a response miss.
- **Reveal and policy:** check-in instructions, exact-address reveal on `accepted`, and the cancellation policy field.
- **Display helpers:** phase helper and display-only total in `lib/stays.ts`.
- **Calendar:** multi-listing calendar on a new bounded `availability.forOwner`, plus the iCal export behind a per-listing secret token.
- **Rate limit:** `inquiries.create` limited to 10/day per account (04 H3).
- **Notifications:** `notify()` at each `bookingEvents` insert.
- **Email:** booking email templates for the new events.

Phase 3:
- Inquiry list and detail, requests and stays moved onto `PageHeader`, `Widget`, `.ds-table` and `Empty` (01 13 #6 names `landlord/requests`).
- Styled loading for `/listings/[id]/request` (05).
- `MotionText` on status changes.

Acceptance:
- Tests cover these transitions: offer sent, accepted and declined; pending to expired by the cron; address hidden before acceptance and shown after; calendar export token rejects a wrong token; rate limit rejects the 11th inquiry per day.
- Screenshots of the inquiry detail with an offer and of the calendar (fixture harness, section 6).

### Area C - Messaging and realtime (03 2.3; 01 section 12 typing dots)
Owns:
- **Convex:** `convex/messages.ts`, `convex/lib/messaging.ts`, `convex/inbox.ts`, `convex/messageSearch.ts`, `convex/messageTemplates.ts`, `convex/realtime.ts`.
- **Realtime plumbing:** `app/api/realtime/token/route.ts`, `lib/realtime.ts`.
- **Components:** `components/{typing-indicator,conversation-details,message-composer-tools,message-search,contact-modal,report-dialog,delete-lead-dialog}.tsx`.
- **Pages:** `app/dashboard/messages/**`.
- **Tests:** `tests/{messaging,inbox-pagination,message-search,inbound-email}.test.ts`.

Phase 2:
- **Ably realtime:** port, gated on `ABLY_API_KEY`. The token route uses `lib/auth-server.ts` `isAuthenticated`/`fetchAuthQuery`, and capability is limited to the caller's conversations.
- **Rate limits:** `sendMessage` at 30/hour and 200/day, and new conversations at 20/day (04 H3).
- **Notifications:** `notify()` on send, coalesced per conversation.
- **Booking events:** shown inline in the thread from `bookings.events`, with no synthetic messages (1.1 resolved that they are not shown today).
- **Offers:** mount `send-offer-button`.

Phase 3:
- 05 messages fixes: "Blocked Users" changed to sentence case, the pane offset. The page moved onto primitives (01 13 #6).
- Typing dots and presence dot appear only with real Ably presence. With no key, nothing renders (no fake data).

Acceptance:
- Tests for the rate limit and for event rows in the thread.
- The token route returns 503 without a key and 401 without a session.
- A UI test or screenshot shows no typing UI when Ably is disabled.

### Area D - Notifications and app shell (03 2.6)
Owns:
- **Convex:** `convex/notifications.ts`, `convex/validators/notifications.ts`.
- **Notification UI:** `app/dashboard/notifications/**`, `components/notification-bell.tsx`, `app/dashboard/settings/**` (new: notification preferences, linking existing `lead-email-preferences.tsx` and `message-email-settings.tsx`; it does not edit them).
- **Shell:** `components/navbar.tsx`, `app/dashboard/layout.tsx`, `app/dashboard/page.tsx`, `app/dashboard/error.tsx`, `components/dashboard/**`.
- **Tests:** `tests/dashboard-navigation.test.ts`, `tests/notifications.test.ts` (new).

Phase 2:
- **Backend:** list, unreadCount, markRead and markAllRead, all bounded and paginated.
- **UI:** bell in the public navbar (signed in) and the dashboard bar, using the `.t-notification-badge` motion. The notifications page uses `Empty`.
- **Navigation:** the nav entries listed in the contracts above.

Phase 3:
- Sidebar icon weight made consistent (05).
- "Component library" hidden for end users.
- `dashboard/error.tsx` rebuilt as `Empty` (01 section 9).
- `NumberPop` on nav counts.
- The localStorage key rename (01 13 #20) is not done, because it resets users' rail state.

Acceptance:
- Tests: users can read only their own notifications, and unread count and markAllRead are bounded.
- The navigation test asserts the new entries per role and that Component library is hidden for non-admins.
- Screenshots of the bell open and of the notifications page (fixture).

### Area E - Admin, trust and safety, abuse (03 2.5, rows 14, 15, 18; 04 H3 housing, H4, M1-M4, M7, M8, L2, L6, L11)
Owns:
- **Admin and accounts:** `convex/admin.ts`, `convex/adminAccounts.ts`, `convex/users.ts` (after Phase 1), `convex/analytics.ts`, `convex/reviews.ts`, `convex/lib/reviews.ts`, `convex/reviewNotices.ts`, `convex/reviewEmails.ts`.
- **Support and abuse surfaces:** `convex/support.ts`, `convex/supportEmails.ts`, `convex/emails.ts`, `convex/referrals.ts`, `convex/housingRequests.ts`, `convex/leadOffers.ts`, `convex/marketInsights.ts`, `convex/geo.ts`, `convex/savedSearches.ts`, `convex/waitlist.ts`.
- **Shared helpers:** `convex/lib/turnstile.ts`, `convex/lib/rateLimit.ts`, `convex/lib/audit.ts`, `convex/maintenance.ts` (new in 1B), `convex/validators/{admin,waitlist}.ts`.
- **Pages:** `app/dashboard/admin/**`, `app/dashboard/support/**`, `app/dashboard/housing-requests/**`, `app/dashboard/reviews/**`.
- **Components:** `components/{staff-listing-review,review-actions,review-card,review-form,review-email-requests,public-reviews,star-rating,identity-panel}.tsx`.
- **Tests:** `tests/{support,reviews,review-invitations,housing-requests,lead-offers,market-insights,geo,admin,waitlist,rate-limit}.test.ts`.

Phase 2:
- **Suspension:** `admin.suspendUser` / `unsuspendUser` set `suspendedAt`, call `revokeAuthSessions` and reconcile listings, and write an audit entry.
- **Audit coverage:** `audit()` in role changes, moderation, suspension and waitlist invite. Audit log console.
- **Admin consoles:** waitlist console (list, invite, CSV export). Bookings console over `by_status_created`. Bounded overview.
- **Bounded queries:** paginated, projected admin users and listings queries replace `getAll` (M7). After that, A deletes `listings.getAll`, and E deletes `users.getAll`.
- **Analytics:** owner analytics read from aggregates (M8).
- **Abuse limits:** contact form gets a global anonymous cap plus Turnstile via the new `support.submitContactVerified` action (M1). Housing requests: no more than 5 open per user, and `createAgency` limited to 3/day (H3). `marketInsights.recordSearch` gets a global cap and a sharded `all` row (M3). Separate geocode buckets for anonymous and host use (M4). Saved searches capped at 25 (L11). Profile field length caps (L2). `adminAccounts.list` search uses an index (L6).
- **Waitlist backend:** `waitlist.join({ email, name?, role?, turnstileToken })` action.
- **Email links:** fixed `emails.ts`. Links come from `NEXT_PUBLIC_APP_URL`, `EMAIL_FROM` is required, the dead `welcomeEmailHtml` is deleted, and approval email is decided (H4).

Phase 3:
- `admin/listings`, `admin/reports` and the other admin pages, plus `dashboard/reviews`, moved onto primitives. Lucide replaced.

Acceptance:
- Tests: a suspended user is refused by `requireUser`, their sessions are deleted, their listings are unpublished, and an audit row is written. An unsuspended user is restored. A non-admin is refused on every `admin.*` function. Each rate limit rejects at the threshold. `waitlist.join` rejects without a valid token when the secret is set and accepts without one when it is unset. No admin page imports `listings.getAll` or `users.getAll`. `grep -rn furnishfinder convex` returns 0.

### Area F - Public content, legal, waitlist and platform hardening (03 2.7-2.8 pages, rows 16-17; 04 H2, M11; 05 legacy routes)
Owns:
- **Legal and content pages:** `app/{terms,privacy,cookies,accessibility,legal,host-terms,community-guidelines,nondiscrimination,cancellation-policy,copyright,waitlist,about,careers,press,affiliates,success-stories,contact,housing-request,referral,market-insights,billing,pricing,list-your-property,cities,blog,resources,guides}/**` (excluding `app/referral/join`, which is Phase 1).
- **Root files:** `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx` (new), `app/layout.tsx`, `next.config.ts` (after Phase 1).
- **Shared:** `lib/legal.ts` (new), `components/footer.tsx`, `components/public-page.tsx`, `components/ui-system/public.css`, `components/use-market-search.ts`, `components/checkout-button.tsx`, `components/brand.tsx`.

Phase 2:
- **Headers:** security headers and `poweredByHeader: false` (04 H2). CSP starts as `frame-ancestors 'self'` only; the full CSP stays report-only and lists the hosts in 04 H2.
- **Static rendering:** remove root `force-dynamic` (allowed now, after Phase 1). Add Suspense around the `useSearchParams` users in owned files. For non-owned files (`app/dashboard/messages`, `search-pill`), F sends the request to C and A **before** removal, and the removal lands only after they merge. Static-render marketing and legal pages. Add `images.formats`. Add `global-error.tsx`. `error.tsx` shows a generic message.
- **Legal:** port the 5 legal pages' text into Globe's legal layout, as drafts per D9. Build the `lib/legal.ts` registry that drives `/legal`, the footer and the sitemap. Add terms clauses (03 2.8). Fix the content errors (05 content H, per D5 and D6): `furnishfinder.com`, the processor list, terms section 5 against paid publication, the referral reward claim, and unbacked guide numbers and response-time promises.
- **Waitlist and contact:** waitlist page in public style, with `<Turnstile/>`. Contact page switched to `support.submitContactVerified`.

Phase 3:
- Every route in the 05 section 2 table moved onto `PublicFrame`/`PublicHeader`, Instrument Sans, neutral palette and pill CTAs at standard size, in sentence case. Removed: `#333` bands, `#1B2A6B`, blue links. This covers `.public-workflow` (H), 404 and billing pages with navbar and footer, the cities container and select, pricing CTAs, `<details>` markers, the back-link pattern (drop it), and the guide comparison table on mobile.
- Scroll progress on legal and guides, and reveal on scroll on content pages (01 section 12).

Acceptance:
- `curl -I` on a built `next start` shows HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy and COOP, and no `X-Powered-By`.
- `grep -rn "furnishfinder\|1B2A6B\|Mapbox\|Stripe" app components` returns 0 (or the ruling is documented per D5).
- `next build` output marks the legal and marketing routes static.
- Screenshots at both widths of every route in the 05 section 2 table, with each 05 H and M item ticked off in a checklist file.

### Area F2 - Listing detail, public profiles, SEO and agent API (03 2.9, row 12; 04 M11)
Owns:
- **Listing detail and profiles:** `app/listings/[id]/page.tsx`, `app/listings/[id]/listing-client.tsx` (new), `app/listings/[id]/{layout,loading,error}.tsx`, `app/landlords/**`, `app/travelers/**`.
- **SEO and agent API:** `app/robots.ts`, `app/sitemap.ts`, `app/api/v1/**`, `public/openapi.json`, `public/llms.txt`.
- **Components:** `components/public-experience/{property-sections.tsx,property.css}`, `components/{listing-details,photo-gallery,share-listing-button,landlord-badges,listing-phone-contact,use-listing-observation,property-units,owner-protection-tools}.tsx`.
- **Convex:** `convex/lib/publicListingDetail.ts`, `convex/publicOwnerListings.ts`, `convex/phoneContacts.ts`, `convex/listingPerformance.ts`.
- **Tests:** `tests/{public-owner-listings,phone-contacts,listing-performance,listing-details}.test.ts`.

Phase 2:
- Server/client split of the listing page with the body moved verbatim; `generateMetadata` and JSON-LD (city level, with a timeout).
- Organization and WebSite JSON-LD is handed to F as a component that F mounts in `app/layout.tsx`.
- robots and sitemap (route list per 04 M11). `/api/v1` search, intent and listing, plus `openapi.json` and `llms.txt`. The API reuses A's `lib/intent.ts` read-only and is rate-limited by IP hash through E's `rateLimit`.
- Mount `<ListingVideo/>`.

Phase 3:
- Lucide amenity icons replaced with Phosphor.
- Styled loading for `/travelers/[id]`.
- Listing error page rebuilt.
- Property page verified with fixture data.

Acceptance:
- The built HTML of `/listings/<id>` contains `<title>` and JSON-LD with no street address (tested with a mocked fetch).
- `/robots.txt` disallows `/dashboard`, `/account`, `/onboarding`, `/api`, `/billing` and `/local-preview`.
- The `/api/v1` handlers are unit-tested.

### Area G - Host listing management and Mux video (03 2.10; 05 landlord dashboards)
Owns:
- **Convex:** `convex/media.ts`, `convex/validators/media.ts`, `convex/files.ts`, `convex/photoRetention.ts`, `convex/units.ts`, `convex/payments.ts` (non-auth parts), `convex/creem.ts`, `convex/billingWebhook.ts`.
- **Video and photo components:** `components/{listing-video-editor,listing-video,listing-details-editor,listing-photo-editor,photo-upload,photo-adjust-dialog,publication-status,map-eligibility-panel}.tsx`.
- **Landlord pages:** `app/dashboard/landlord/{page,analytics,billing}/**` and `app/dashboard/landlord/listings/**`, except `[id]/availability`.
- **Tests:** `tests/{photos,photo-retention,units,publication,billing}.test.ts`.

Phase 2:
- **Video backend:** port Mux, gated on env, with re-approval per D7. The owner check is `listing.landlordId === user._id || admin`.
- **Editor integration:** video editor section in the edit page. Mount A's tag picker and B's policy fields in `listing-details-editor.tsx`.

Phase 3:
- 05 landlord fixes: field style unification in `listings/new` (sentence-case labels, one button shape, bounded width), the identity panel text size, blue link, mobile footnote clipping and the table header on mobile, and card height alignment.
- Wording: "Last 30 UTC days" replaced.
- Lucide replaced.

Acceptance:
- Tests: the Mux webhook signature is verified; only the owner or an admin can create an upload; a video change sets the listing to pending (if D7 is yes).
- Screenshots of `listings/new`, edit and the landlord home at both widths.

### Area I - Account, onboarding and traveler dashboards (05 onboarding, account; 01 13 #3)
Owns:
- **Pages:** `app/account/{page,saved,layout}.tsx` and `app/account/saved/**` (not `stays` or `security`), `app/onboarding/**`, `app/dashboard/{tenant,profile,rental-tools}/**`.
- **Components and CSS:** `components/onboardingwizard.module.css`, `components/public-experience/account.css`, `components/{avatar-upload,profile-image-editor,lead-email-preferences,remove-saved-dialog}.tsx`.
- **Convex:** `convex/saved.ts`, `convex/rentalTools.ts`, `convex/rentalDocs.ts`, `convex/rocketSign.ts`, `convex/insurance.ts`, `convex/identity.ts`, `convex/profileImageFiles.ts`, `convex/documentFiles.ts`.
- **Tests:** `tests/{rental-documents,insurance,profile-images}.test.ts`.

Phase 2: no new features beyond Phase 1 (`/account/security` is Phase 1's). Toast copy fixes ("Profile updated", 01 section 11). Investigate the screening role copy with fixture data (05 "unclear").

Phase 3:
- The onboarding font fix (`'Instrument Sans'`) and logo offset.
- Profile page navy and lucide removed.
- Tenant pages moved onto primitives.
- `font-bold` replaced with 600/650 in owned files.

Acceptance: screenshots of onboarding, `/account`, `/account/saved` and the tenant dashboard at both widths, with fixtures.

### Area V - Design system and global motion (01 sections 10, 12, 13)
Owns `components/ui-system/**` except `public.css` (F) and `clerk-appearance.ts` (deleted in Phase 1), `components/ui/**`, `components/public-experience/{experience.css,motion.tsx}`, `app/globals.css`, `tailwind.config.ts`, `app/dashboard/design-system/**`, and the dead files `components/{how-it-works,stats-bar,trust-section,search-bar}.tsx`.

Phase 2, early, so areas can consume it:
- **Focus ring fix (01 13 #1, WCAG).**
- **Slider styles (05 H)**, requested by A.
- **Tokens:** a single motion token source (13 #13), with the dead `w-heart-pop` removed (13 #14). Public token variables `--w-ink`, `--w-muted`, `--w-line` and `--w-fill`, with no pixel change.
- **Micro-interaction primitives** using Globe tokens only, each added to the reduced-motion block:
  - press scale on `.ds-button` and the `w-*` pills listed in 01 section 12;
  - chip pop on `aria-pressed` change;
  - `Reveal` (one shared IntersectionObserver, `data-revealed`, visible without JS);
  - `ScrollProgress`;
  - a finite `t-skeleton` card skeleton.
- **Not added:** magnetic hover, tilt or perpetual shimmer (01 section 12 verdicts).

Phase 3:
- Delete dead Radix shims, the dead legacy components, `generated-tokens.css` v1 and the dead keyframes. Uninstall unused `@radix-ui/*` through the package owner (V owns `package.json` in Phase 3 only, after all areas merge).
- Remove the `slate` remaps from `styles.css` once areas have migrated.

Acceptance:
- A keyboard pass on `/dashboard/landlord/listings/new` and `/contact` shows a visible focus ring on every input.
- With `prefers-reduced-motion: reduce` emulated in Playwright, no animation or transition runs on home, search or dashboard.
- `/dashboard/design-system` shows each new primitive.

### Ownership collisions this layout removes (relative to 03 section 5)
- `convex/support.ts` was split between E and F. Now E only. F calls E's action.
- `components/listing-details-editor.tsx` was split between A and B, with no owner for B's new fields. Now G only, with handoff components from A and B.
- `components/conversation-details.tsx` was split between B and C. Now C only, with B's button component.
- `convex/listings.ts` was needed by A, E and G. Now A only. E gets new queries in `convex/admin.ts`.
- `navbar.tsx`, `dashboard/layout.tsx` and `navigation.ts` were split between D, E and the auth stream. Now D only in Phase 2, after Phase 1 completes.
- `convex/schema.ts`, `crons.ts`, `http.ts`, `_generated`, `package.json` were edited by every group through S. Now frozen after 1B. V takes `package.json` in Phase 3 for removals only.
- Status-union ripple into others' files is done once in 1B.
- The 33 `getByClerkId` pages: Phase 1 finishes before any area starts, so there is no overlap.

---

## 6. Phase 4 - Verification and delivery (single owner)

1. **Gates.**
   - `npx tsc --noEmit` is clean.
   - `npx vitest run` passes, and the count is reconciled against the Phase 0 baseline (deleted Clerk suites listed; every area's new tests named).
   - `npm run build` passes with placeholder env.
   - Lint is reported as not runnable (1.4 item 2), not as passed.
2. **Grep gates.**
   - Clerk: 1A acceptance.
   - Content: `furnishfinder`, `1B2A6B`, `slate-` in owned public routes, `lucide-react` (target 0, or a remaining list with owners).
   - Error helper: no user-facing `throw new Error("` left in `convex/` outside the documented internal list.
3. **Fixture harness for data screenshots (requirement 1.4 item 7).**
   - Add `app/(qa)/qa/[screen]/page.tsx`. It returns `notFound()` unless `NODE_ENV !== "production"` and `QA_FIXTURES=1`, the same pattern as `localPreviewRequestAllowed`.
   - It renders real page components under a `ConvexProvider` whose client is a fake serving fixtures keyed by function name, from `tests/fixtures/qa/*.json`.
   - Feasibility is **UNKNOWN**. It depends on whether a fake `ConvexReactClient` can satisfy `useQuery`/`usePaginatedQuery` in Convex 1.48. Spend at most a timeboxed spike on it. If it fails, the delivery report lists every data screen as "not visually verified in sandbox; pending seeded-backend run".
   - Never report a data screen as verified without an image.
4. **Screenshots.**
   - `scripts/qa/shot.cjs` at 1440x900 and 390x844 for every route in 05 plus the new routes: waitlist, 5 legal pages, notifications, settings, calendar, admin audit, admin waitlist, admin bookings, account security, sign-in and sign-up.
   - Each image is looked at. A checklist maps every 05 H and M item to a screenshot and a pass or fail.
   - Inner-scroll dashboard panes get element screenshots, which fixes 05's 900px capture limit.
5. **Reduced motion and keyboard passes** (V acceptance), repeated on the final build.
6. **Docs.**
   - `docs/auth.md` (Phase 1).
   - An env var table that merges 02 section 8 with Ably, Mux, Turnstile, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_PRIVACY_EMAIL` and `QA_FIXTURES`.
   - The operator runbook (02 step 11 plus M0-M3).
   - The client decision list (section 2) with answers or defaults applied.
7. **Operator-only items, reported as pending and not as done:**
   - P-OP1 real-deployment auth smoke;
   - M0 user count and the M1 Clerk export;
   - Resend domain verification;
   - Google redirect URI;
   - SMS vendor;
   - Ably, Mux and Turnstile keys;
   - counsel review;
   - the seeded-backend screenshot run.

Acceptance for delivery: every gate in items 1-2 passes; every 05 H item has a passing screenshot or an explicit "blocked by sandbox" line; the decision list and the operator list are in the delivery report.

---

## 7. Test-count arithmetic

Baseline: 506 tests in 50 files. Phase 1 deletes `clerk-contact-events` (10) and `contact-http` (5), and rewrites `contact-verification` (10), `email-contacts` (6), `account-offboarding` (8), `account-types` (4) and `local-preview` (2). Every later count must be at least 506 − 15 + (new tests). Each PR states the arithmetic.

---

## 8. Top risks

1. **Nothing auth-related can be exercised end to end here.** Convex cloud, Better Auth over HTTP, Resend and browser sign-in are all blocked. Phase 1 can be verified only by convex-test, typecheck, build and static screenshots, plus the operator smoke P-OP1. A1 (the real JWT claim mapping) stays unverified until then.
2. **Data screens cannot be screenshotted** unless the fixture-harness spike works. "Visually inspected" will otherwise cover only chrome, empty states and static pages.
3. **Email is on the sign-in critical path.** A Resend misconfiguration in production means no one can log in.
4. **The phone verification regression** (A3, D2) if legacy proofs are revoked and no SMS vendor is chosen.
5. **Hand-edited `_generated/api.d.ts`** (02 R3). `tsc` catches type drift but not runtime drift. The first real `npx convex dev` must regenerate it and diff the result.
6. **Removing `force-dynamic`** can break the build through `useSearchParams` without Suspense. Sequencing in area F handles it, and the build gate checks it.
7. **Legal and content claims** (competitor domain, wrong processors, contradictory terms, unbacked numbers) are client liability. Engineering can remove them but cannot approve replacements (D5, D9).
8. **Phase 1 is a large single-owner step:** about 40 frontend files, 25 Convex files and 44 test files. It is the critical path. Splitting it reintroduces collisions on `lib/auth.ts`, `users.ts` and every page, so it stays single-owner and gets a strict checklist (02 section 2) instead.

---

## Appendix - Phase 0 results

To be filled by the Phase 0 owner: tsc, vitest count, build result, Clerk grep count, Next advisory ID.

Phase 0 results (2026-12-18):
- `npx tsc --noEmit`: clean. `npx vitest run`: 506 passed, 48 files.
- `next build` on Globe's Next 16.4.3: refused with SecurityFatalError (advisories for 16.0.0 to 16.4.4: root-param cache disclosure, SVG rejection bypass in image optimization, HttpOnly cookie exposure on Edge routes, cross-client response injection). Bumped to `next@16.5.3`; build passes with only `NEXT_PUBLIC_CONVEX_URL` set (no Clerk key needed while root `force-dynamic` stays).
- Clerk grep (`@clerk|clerkId|CLERK_|clerkDeletedAt|getByClerkId` in app, components, lib, convex, tests): 127 files.
- Screenshot script saved to `scripts/qa/shot.cjs` with `scripts/qa/routes.txt`.

## Appendix - Frozen after 1B

Phase 1B results (2026-12-18). Gates: `npx tsc --noEmit` clean; `npx vitest run` 578 passed in 57 files (Phase 1A ended at 544 in 52; 1B adds 34 tests in 5 files and deletes none); `next build` passes with only `NEXT_PUBLIC_CONVEX_URL` set.

These files are frozen for Phase 2. A change goes to the Phase 4 owner as a request, not as an edit:
- **`convex/schema.ts`.** It holds every new table and field. Shapes live in the area's own `convex/validators/<domain>.ts`:
  - `admin.ts`: `rateLimits`, `auditLog`;
  - `notifications.ts`, `waitlist.ts`, `media.ts` (`listingVideos`);
  - `search.ts`: `listings.tags`, `listings.searchText`, plus the `search_text` index;
  - `bookings.ts`: `offered` and `expired`, the offer fields, `by_status_created` and `by_status_expires`;
  - `listingDetails.ts`: `checkInInstructions`, `cancellationPolicy`;
  - `calendars.ts`: `calendarExports`, which stores the iCal token as a hash.
- **`convex/crons.ts`.** It has `inquiries.expireStale` every 15 minutes and `maintenance.pruneRateLimits` daily.
- **`convex/http.ts`.** It routes `POST /mux/webhook` to `media.muxWebhook` and `GET /ical/<token>.ics` to `calendarFeeds.exportIcal` (prefix `/ical/`).
- **`convex/_generated/*`.** `api.d.ts` was edited by hand for:
  - `admin`, `maintenance`, `media`, `notifications`, `realtime`, `waitlist`;
  - `lib/audit`, `lib/errors`, `lib/notify`, `lib/rateLimit`, `lib/stubs`;
  - `validators/admin`, `validators/media`, `validators/notifications`, `validators/waitlist`.
  Diff it against the first real `npx convex codegen`.
- **`package.json` and the lockfile.** 1B added `ably@2.30.0`, `@mux/mux-player-react@3.14.1` and `@mux/ts@16.7.1`. `@mux/ts` replaces the plan's `@mux/mux-node`, which npm marks deprecated and renamed to `@mux/ts` (15.5.1 is its last release). V takes `package.json` in Phase 3 for removals only.

The `offered` and `expired` statuses, and the four new event actions, produced no `tsc` error in the root or `convex/` projects, so no file needed a fix. Nothing writes them yet. Area B must add them wherever a list names closed statuses (for example `convex/rentalTools.ts:50`).

Shared contracts that are now live:
- `userError` / `errorMessage`. See `docs/errors.md`, including the internal-invariant list that `tests/errors.test.ts` enforces.
- `rateLimit(ctx, key, { max, windowMs, message? })`. Windows are at most 24 hours.
- `audit(ctx, { actorId?, action, targetType, targetId, detail? })`.
- `notify(ctx, { userId, kind, title, body?, href?, groupKey? })`. It skips blocked recipients, drops off-site links and coalesces on `groupKey`.

Stubs that keep their final signatures and wait for their owner (`grep -rn "notAvailable\|Phase 1B stub" convex`):
- `notifications.*` (D);
- `admin.*` (E). The admin check is already in place.
- `waitlist.join` (E);
- `media.*` (G);
- `realtime.*` (C);
- `inquiries.expireStale` and `calendarFeeds.exportIcal` (B).

Phase 1B review (2026-12-18), checked against "Acceptance 1B". Gates after the fixes: `npx tsc --noEmit` clean (root and `convex/`); `npx vitest run` 585 passed in 57 files (578 + 7 regression tests, none deleted); `next build` passes with only `NEXT_PUBLIC_CONVEX_URL` set. Found and fixed:
- `CalendarImportError` extended plain `Error`, so a bad link in `calendarFeeds.link` would have reached owners as "Server Error". It is now a `ConvexError`. The static gate in `tests/errors.test.ts` now follows `lib/` imports transitively and also flags custom plain-`Error` subclasses.
- Nine user errors echoed document ids ("Listing <id> not found"). They no longer do, and a test forbids it.
- The photo and profile-image HTTP actions forwarded any caught `error.message`. They now forward only `userError` data (`userErrorText`).
- The user-scoped stubs `notifications.markRead`, `notifications.markAllRead`, `media.createVideoUpload` and `media.deleteVideo` accepted signed-out callers. They now refuse them, so areas D and G start from the guard.
Checked with no change needed: the status union adds no client-writable path (no public argument takes `inquiryStatus` except the admin-only filter); every new field on an existing table is optional; `_generated/api.d.ts` lists exactly the modules on disk; the crons and http routes resolve to existing internal functions and handlers; no UI call site reads a raw `e.message`.
