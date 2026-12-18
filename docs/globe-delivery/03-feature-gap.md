# 03: Feature gap analysis (Globe vs. commit 3f6a066)

Date: 2026-12-18. Base: branch `claude/kind-bell-7si9ym` at `b981377`, which has the same tree as Globe (`codex/furnished-finder-parity` @ `2c35c62`). Comparison source: commit `3f6a066` (the earlier work on the pre-Globe codebase).

How to read this:
- "Globe" means the current working tree. "Old" means `3f6a066`. To read an Old file, run `git show 3f6a066:<path>`.
- Verdicts: **KEEP** (leave Globe as it is), **EXTEND** (build on Globe's existing modules), **PORT** (take logic from Old and rewrite it against Globe's schema). Nothing from Old's UI is ported. Old's pages and components are reference for behaviour only. Every new screen uses Globe primitives: `components/ui-system/*`, `components/public-page.tsx` `PublicFrame`, `components/public-experience/*.css`, `components/ui-system/motion.css`, `components/public-experience/motion.tsx`, and Phosphor icons.
- I did not run anything for this analysis. Evidence comes from reading source only. Where I could not verify something, it is marked **UNKNOWN**.

## 0. Headline findings

1. **Globe is the deeper product on almost every FurnishedFinder-parity axis.** It has housing requests and lead offers, rental tools with e-sign and documents, iCal import, identity and phone verification, moderated two-way reviews with invitations, market insights, an owner performance view, Creem listing subscriptions, grouped units, geospatial search and an AI guided search. Old is shallower on all of these. Most of Old's backend should **not** be ported wholesale. Its `bookings`, `messages`, `reviews` and `listings` modules would replace stronger Globe modules and break 506 Globe tests.
2. **What Old genuinely adds:**
   - deterministic intent parsing plus a tag taxonomy;
   - additions to the host booking flow: special offers, request expiry, check-in info and address reveal, cancellation policy, a stay phase model, and a multi-listing host calendar;
   - an in-app notification center;
   - Ably typing and presence;
   - Mux listing video;
   - Turnstile;
   - a generic rate limiter;
   - a generic admin audit log, plus user suspension and admin consoles for waitlist, audit and bookings;
   - a waitlist;
   - five missing legal pages;
   - SEO surfaces: robots, sitemap, per-listing metadata and JSON-LD;
   - an agent surface: `/api/v1`, `openapi.json` and `llms.txt`;
   - security headers.
3. **Globe security and performance gaps found while comparing:**
   - **No security headers.** `next.config.ts` has no `headers()` and leaves `poweredByHeader` at its default.
   - **The root layout forces every route to be dynamic** (`app/layout.tsx:12` `export const dynamic = "force-dynamic"`).
   - **The listing detail page is a client component with no per-listing metadata** (`app/listings/[id]/page.tsx:1` `"use client"`).
   - **Unbounded `.collect()` in admin queries:** `convex/users.ts:279` `getAll` and `convex/listings.ts:873` `getAll`.
   - **No rate limit on `messages.sendMessage` or `inquiries.create`.** A grep found limits only in `support.ts:60` and the per-feature `*Limits` tables.
   - **No bot protection on the public `support.submitContact`** (`convex/support.ts:107`).
   - **No account suspension capability.** No `suspend` exists anywhere in `convex/`.
4. **Auth coupling.** 82 files reference Clerk. The Better Auth migration is a separate workstream (see `docs/auth-migration/`). Every port below that touches identity must call Globe's `requireUser` (`convex/lib/auth.ts:34`) and never Clerk directly. That way the auth swap stays a single-owner change. Old's `app/api/realtime/token/route.ts` and `app/listings/[id]/data.ts` both import `@clerk/nextjs/server`, so they must be rewritten against the new session helper rather than copied.

## 1. Requirement-by-requirement matrix

| # | Requirement | Globe status | Evidence (Globe) | Old implementation | Verdict |
|---|---|---|---|---|---|
| 1 | FurnishedFinder parity (core marketplace) | **Has (mostly)** | `docs/furnished-finder-parity.md` ledger; `convex/housingRequests.ts`, `leadOffers.ts`, `rentalTools.ts`, `rentalDocs.ts`, `rocketSign.ts`, `insurance.ts`, `calendarFeeds.ts`, `marketInsights.ts`, `identity.ts`, `phoneContacts.ts`, `payments.ts`/`billingWebhook.ts` (Creem), `units.ts` | Thinner versions of the same domains | **KEEP**. Remaining parity items are acceptance and provider work listed in the ledger, not missing code. |
| 2 | Intent search with tags ("rustic winter cabin in Arizona", no map) | **Partial** | AI-only `convex/guidedSearch.ts:126` `interpret` (gated `AI_SEARCH_ENABLED=1`, `guidedSearch.ts:15`; currently disabled, see `docs/guided-search.md`). `lib/guided-search.ts` `interpretGuided`. No `tags` field on `listings` (`convex/schema.ts:588-676`). No free-text index on listings. `lib/search-options.ts` `PROPERTY_TYPES` lacks Cabin/Cottage/Loft/Guesthouse. | `lib/taxonomy.ts` (TAGS, `sanitizeTags`, `deriveSystemTags`, `buildSearchText`, `normalizeState`). `lib/intent.ts` (`parseIntent`, `intentChips`, `removeChip`, `intentToParams`, `sanitizeIntent`). `convex/listings.ts:776-1035` (`intentValidator`, `search`, `searchByQuery`, `getTagCounts`, `backfillSearchText`). `tests/intent.test.ts`. | **PORT** taxonomy and intent as pure libs, and **EXTEND** Globe search (details in §2.1). |
| 3 | User account | **Has** | `app/account/{page,saved,stays}`, `app/dashboard/profile`, `convex/travelerDashboard.ts`, `convex/accountOffboarding.ts`, `profileImages.ts`, `phoneContacts.ts` | `app/dashboard/{settings,profile,trips}` | **KEEP**. Add a notification-preferences section when §2.4 lands. |
| 4 | Admin dashboard | **Partial** | `app/dashboard/admin/{page,listings,reports,reviews,support,users}`. Backend: `convex/adminAccounts.ts` (`list`, `update` role/name), `reviews.queue/moderate/resolveFlag/history`, `support.queue/review`, `listings.approveListing/rejectListing`, `components/staff-listing-review.tsx`, `analytics.getPlatformStats`. `admin/reports/page.tsx` still uses legacy shadcn `Card` and `lucide-react` with unbounded `listings.getAll` and `users.getAll`. | `convex/admin.ts` (overview, `listUsers` paginated, `setUserRole`, `suspendUser`, `unsuspendUser`, `setVerification`, `listReports`/`resolveReport`, `hide/unhideReview`, waitlist list/invite/export, inbound, `listAuditLog`, `listBookings`). Pages `admin/{audit,bookings,inbound,waitlist}`. | **EXTEND** Globe admin. **PORT** suspension, audit log, waitlist console, bookings console and the overview counts. Drop Old `reports`/`inbound`, because Globe `support` cases already cover them. |
| 5 | Legal pages | **Partial (4 of 9)** | Present: `app/terms` (146 lines), `privacy` (413), `cookies` (269), `accessibility` (284), and the index `app/legal/page.tsx` (lists 4). Footer bottom links only privacy, terms and cookies (`components/footer.tsx:4`). | `app/host-terms` (298), `community-guidelines` (200), `nondiscrimination` (164), `cancellation-policy` (191), `copyright` (141), `lib/legal.ts` registry, `components/legal/legal-document.tsx` | **PORT content** of the 5 missing pages into Globe's legal layout. **EXTEND** `/legal` and the footer. Review Old `terms` (523 lines) against Globe `terms` (146) for missing clauses (§2.8). |
| 6 | Waitlist page | **Missing** | grep "waitlist" across `app`, `components` and `convex`: none | `app/waitlist/page.tsx`, `convex/waitlist.ts` (`join` action with Turnstile, `joinInternal`, `stats`), `waitlist` table, admin `listWaitlist`/`inviteWaitlist`/`exportWaitlist` | **PORT** backend. Build the page fresh in Globe's public style. |
| 7a | Booking requests | **Has** | `convex/inquiries.ts:40` `create` (idempotent `clientRequestId`, occupancy and pets), `:251` `respond` (accepted, declined or withdrawn; transactional conflict check and `availabilityBlocks` insert at `:300ff`) | `bookings.request/accept/decline/withdraw/confirm` | **KEEP** Globe's inquiry model. It matches FF's landlord-controlled booking, with no in-app payment. |
| 7b | Special offers (host proposes terms to guest) | **Missing** | `leadOffers.ts` ranks a host's listings against a *housing request* (`lib/leadOffers.ts` `offerRank`). It is not a priced offer to a specific guest. `bookingChanges` (`schema.ts:1131`) covers date and cancel changes on an existing inquiry only. | `bookings.sendOffer` creates an `offered` booking from a conversation; the guest `confirm`s it | **EXTEND** `bookingInquiries`. Add host-created inquiry `origin: "offer"` with offered dates and `offerMonthlyRate`, and a new status `offered` that the guest accepts or declines. Logic reference: Old `convex/bookings.ts` `sendOffer`/`confirm`. |
| 7c | Reservation lifecycle | **Partial** | Statuses pending, accepted, declined, withdrawn and cancelled (`convex/validators/bookings.ts:2`). Date-change and cancel proposals: `bookings.propose`/`decide`/`recordAgreed` (`convex/bookings.ts:180-300`). Event log `bookingEvents` with email delivery state. No expiry of stale pending requests. No upcoming/active/completed phase (Globe derives the review window from dates: `reviewEnd`, `reviewableBooking` in `bookings.get`). | Statuses requested, accepted, confirmed, active, completed, expired and offered. Crons `expireStale` (15 min), `startStays`, `completeStays`, `publishExpiredReviewWindows`. | **EXTEND**: add `expiresAt` and an `expireStale` cron (pending to `expired`, counted as a response miss in `convex/responsiveness.ts`). Derive phase (upcoming, in stay, completed) in a pure helper in `lib/stays.ts`; do not store it. Do **not** port Old's `confirmed` step, which is payment-oriented and not FF behaviour. |
| 7d | Host calendar | **Partial** | Per listing: `app/dashboard/landlord/listings/[id]/availability`, `convex/availability.ts` (add, update and remove blocks), iCal **import** `convex/calendarFeeds.ts` (Airbnb and Vrbo). No multi-listing calendar. No iCal **export** (no `text/calendar` anywhere). | `app/dashboard/landlord/calendar/page.tsx` (multi-listing) | **EXTEND**: build a multi-listing host calendar view on `availability.getByListing` plus a new bounded `availability.forOwner`. Add an iCal export HTTP route (`convex/http.ts`) with a per-listing secret token. |
| 7e | Messaging | **Has (strong)** | `convex/messages.ts` (send, read, unread, archive, block), `convex/inbox.ts` (folders all, unread, archived, blocked; paginated), `messageSearch.ts` (full-text `search_content`), inbound email replies (`inboundEmails.ts`, `emailIngress.ts`), `threadContext.ts`, `components/message-composer-tools.tsx` | `convex/messages.ts`, `lib/conversations.ts` | **KEEP**. Do not port Old messages. |
| 7f | Quick replies | **Has** | `convex/messageTemplates.ts` (`save`, `remove`, `saveSignature`; up to 10 templates plus signature) | `convex/quickReplies.ts` (max 30) | **KEEP**. Optionally raise the cap. |
| 7g | Two-way reviews | **Has (moderated, not blind)** | `reviews.kind` property or traveler (`validators/reviews.ts:8`); moderation status pending, approved, rejected or removed; `respond`, `flag`, `queue`, `moderate`, `history`, `travelerProfile`; stay-bound `reviewInvitations.ts`; replacement flow | `reviews.create` + `reviewGuest`, blind reveal (published when both are in or after 14 days), category sub-ratings | **KEEP** the model. **EXTEND** (optional, P2): blind reveal as an extra gate (`visibleAfter` set at submit; cleared when the counterpart review is approved or the window ends) inside Globe's existing approval flow. Sub-ratings are optional (P3). |
| 7h | Notifications | **Partial (email only)** | Per-domain email with delivery tracking: `bookingEmails.ts`, `messageEmails.ts`, `leadNotifications.ts`, `reviewEmails.ts`, `searchAlertEmails.ts`, `supportEmails.ts`. Preferences: `components/lead-email-preferences.tsx`, `message-email-settings.tsx`. No in-app notification table, bell or page (`components/navbar.tsx` has no notification UI). | `notifications` table, `convex/notifications.ts` (list, unreadCount, markRead, markAllRead), `convex/lib/notify.ts`, `app/dashboard/notifications` | **PORT** the table, `lib/notify.ts` and the queries. Build the bell and page in Globe UI. Call `notify()` from Globe's existing event points: `bookingEvents` insertion, message send, review approval, listing approve/reject, support reply. |
| 7i | House rules and check-in info | **Partial** | House rules: `listings.details.rules`, plus fees and smoking (`convex/validators/listingDetails.ts`). No check-in instructions. No address reveal tied to acceptance. No cancellation policy field. | `houseRules`, `checkInInstructions` (guest sees them only once confirmed), `cancellationPolicy` flexible/moderate/strict | **EXTEND** `listingDetails` with `checkInInstructions?` and `cancellationPolicy?`. Return them, with the exact address, from `bookings.get` only when the inquiry is `accepted` (host always). Logic reference: Old `bookings.getById`. |
| 8 | Ably realtime (typing, presence) | **Missing** | Convex reactive queries only. No `ably` dependency. | `convex/realtime.ts` (`publish`, `conversationChannel`, `ablyEnabled`), `app/api/realtime/token/route.ts`, `lib/realtime.ts` (client hook), `ably@^2.30` | **PORT** logic, rewritten for Globe. Channel `conversation:<conversations._id>` (Globe `conversations` table, `schema.ts:723`). Token route uses the new auth session. Gated on `ABLY_API_KEY`, with the current Convex behaviour as fallback. |
| 9 | Mux listing video | **Missing** | No `@mux/*` dependency. Photos only (`photoUploads`, `listing-photo-editor.tsx`). | `convex/media.ts` (`createVideoUpload`, `deleteVideo`, `getForListing`, internal apply* handlers), `listingVideos` table, `/mux/webhook` HTTP route with HMAC | **PORT** backend nearly as-is: swap `requireListingOwner` for a Globe owner check. Build a new video editor section and player in Globe UI. |
| 10 | Cloudflare Turnstile | **Missing** | none | `convex/lib/turnstile.ts` (29 lines) | **PORT**. Apply to waitlist, `support.submitContact`, `housingRequests` create (anonymous path, **UNKNOWN** whether one exists) and sign-up (through Better Auth captcha plugin; auth workstream). |
| 10b | Cloudflare R2 / edge | **Missing** | Convex storage only | Doc-only in Old (ADR-007); no code found | **DEFER**. No code to port; Convex storage is adequate. |
| 11 | Agent-ready API | **Missing** | No `public/openapi.json`, `public/llms.txt`, `app/api/v1` | `app/api/v1/{_lib.ts, search/route.ts, intent/route.ts, listings/[id]/route.ts}`, `public/openapi.json`, `public/llms.txt` | **PORT**, rewired to Globe's `api.search.listings` (with `searchFields`) and the public listing detail projection (`convex/lib/publicListingDetail.ts`). |
| 12 | Robots, sitemap, SEO, JSON-LD | **Partial** | Root metadata in `app/layout.tsx`. No `app/robots.ts` or `app/sitemap.ts`. The listing page is a client component, so there is no `generateMetadata` and no JSON-LD. | `app/robots.ts`, `app/sitemap.ts`, `app/listings/[id]/page.tsx` server wrapper with `generateMetadata` + JSON-LD, `data.ts` loader | **PORT** pattern. Split Globe `app/listings/[id]/page.tsx` into a server `page.tsx` (metadata + JSON-LD) and an unchanged client `listing-client.tsx`. Do not alter the visual. |
| 13 | Micro-animations | **Has a system** | `components/ui-system/motion.css` (675 lines), `components/public-experience/motion.tsx` (`MotionText` etc., honours reduced motion) | `docs/architecture/motion.md` token table; `app/template.tsx` | **KEEP** Globe's system. **EXTEND** only where screens lack coverage (new screens from this list must use it). Do not port Old tokens. |
| 14 | Rate limiting | **Partial** | Per-feature tables: `guidedSearchLimits`, `listingPhoneLimits`, `insuranceEstimateLimits`, `marketSearchLimits`, `listingObservationLimits`, `reviewInvitationLimits`; `support.ts:60` local limiter. **None** on `messages.sendMessage` (`convex/messages.ts:35`) or `inquiries.create` (`convex/inquiries.ts:40`). | `convex/lib/rateLimit.ts` fixed window + `rateLimits` table + prune in `maintenance.ts` | **PORT** limiter. Apply to sendMessage (30/min), inquiries.create (10/h), offers, waitlist, reports and API v1. |
| 15 | Audit log | **Partial (domain-specific)** | `supportAudit`, `identityReviewAudit`, `identityResultAudit`, `locationAudit`, `unitAudit`, `rentalDocumentAudit`. No generic admin audit trail; `adminAccounts.update` role changes are not audited (**UNKNOWN** whether `lib/accountRoles.ts` `applyAccountRole` logs; I did not see an insert). | `auditLog` table + writes in every `admin.*` mutation | **PORT** `auditLog` and a `convex/lib/audit.ts` helper. Call it from `adminAccounts.update`, `listings.approve/rejectListing`, `reviews.moderate`, suspension and waitlist invite. |
| 16 | Security hardening | **Gaps** | No headers in `next.config.ts`; `img.clerk.com` remote pattern (remove after Better Auth); unbounded admin queries (see §0) | Old `next.config.ts` `securityHeaders` (HSTS, nosniff, frame, referrer, permissions, COOP) + `poweredByHeader:false` + immutable asset caching | **PORT** headers. Add CSP in report-only mode first, because Leaflet tiles, Convex, Ably and Mux hosts need an allowlist. |
| 17 | Performance | **Gaps** | `force-dynamic` at root; `listings.getAll` / `users.getAll` `.collect()` | Old used `optimizePackageImports` and AVIF/WebP | **EXTEND**: remove root `force-dynamic` and set it per route where auth-dependent. Static-render the marketing and legal pages. Paginate the admin queries. Add `images.formats`. |
| 18 | User suspension / trust & safety | **Missing** | Reports become support cases (`support.report`, `components/report-dialog.tsx:36`); listing `moderationHold`; no account suspension | `admin.suspendUser`/`unsuspendUser`; `requireUser` rejects suspended users; suspension deactivates host listings (commit 1155615) | **PORT**: add a `suspendedAt` field. Enforce it in `requireUser` (auth workstream owns that file, so coordinate). On suspension, set `moderationHold` on the host's listings. |

## 2. Detailed comparisons

### 2.1 Search: Globe guidedSearch, recommendations and geo vs. Old taxonomy, intent and `listings.search`

**Globe has:**
- A strong structured search: `convex/search.ts:14` `listings` with `searchFields` (`convex/validators/search.ts`). It covers bounds, radius, city and state, price, beds, baths, occupancy, types, pets, utilities, parking, amenities, move-in and move-out with flexible days, and sorting (including `recommended` via `convex/recommendations.ts`, `lib/recommendations.ts`).
- Geospatial pins through `@convex-dev/geospatial` (`convex/lib/geo.ts`).
- Address geocoding (`convex/geo.ts`, Census and Geoapify parsers in `lib/geo.ts`).
- An LLM interpretation step (`guidedSearch.interpret`). It is off by default and requires a paid gateway plus consent.

**Globe has no** listing tags, no style/setting/season vocabulary and no free-text relevance index on listings. As a result, "rustic winter cabin in Arizona" works today only if AI is enabled. Even then, "rustic" and "winter" have no field to map onto: `interpretGuided` would leave them as unapplied notes.

**Old adds:**
- A controlled vocabulary of 50+ tags in 5 groups, with synonyms (`lib/taxonomy.ts:39-97`).
- System-derived tags (`deriveSystemTags`).
- `buildSearchText`, which creates a Convex `searchIndex` over title, description, city, state and tag synonyms.
- A deterministic parser (`lib/intent.ts:133` `parseIntent`). It extracts state, city, propertyType, price bounds, bedrooms, pets and tags, and leaves residual text.
- Chip UI helpers (`intentChips`, `removeChip`).

**Port plan:**
1. Add `lib/taxonomy.ts` (from Old), but **reconcile it with Globe**:
   - Use Globe `lib/search-options.ts` as the single source of `PROPERTY_TYPES` and extend it with Cabin, Cottage, Loft and Guesthouse.
   - Map Old's amenity-like tags (`pool`, `gym`, `in-unit-laundry`, `accessible`, `workspace`) onto Globe `AMENITIES` labels instead of duplicating them as tags.
   - Use Globe `lib/locations.ts` for state and city normalization rather than Old's `normalizeState`.
2. Add `lib/intent.ts` (from Old) and change its output type to Globe `SearchFilters` (`lib/search.ts:12`) plus `tags: string[]` plus `text?: string`. Port `tests/intent.test.ts` and adapt it.
3. Schema:
   - Add `tags: v.optional(v.array(v.string()))` and `searchText: v.optional(v.string())` to `listings`.
   - Add `.searchIndex("search_text", { searchField: "searchText", filterFields: ["status", "searchState", "propertyType"] })`.
   - Add a bounded backfill (pattern: `leadOffers.backfill`).
   - Write `searchText` and `tags` in `listings.create`/`update` (`convex/listings.ts:47`, `:188`).
4. Search fields: add `tags?: string[]` and `text?: string` to `searchFields`, `normalizeSearch`, `searchParams`/`parseSearchParams` (`lib/search.ts`) and `matchesSearch` (`lib/search.ts:394`). In `convex/search.ts`, when `text` is present, query `withSearchIndex("search_text")` and post-filter with `matchSearch`. Otherwise keep the current index paths. Rank by tag overlap within the recommended sort.
5. Guided search becomes two-tier:
   - `parseIntent` runs client-side and instantly with no consent needed. It produces chips and the URL.
   - The AI `interpret` stays an optional refinement when enabled. Add `tags` to `guidedSchema` (`lib/guided-search.ts:32`) so the AI can emit taxonomy IDs.
6. Owner side: add a tag picker (grouped, max 16, via `sanitizeTags`) to `components/listing-details-editor.tsx`. Show tags on the listing page and the card.
7. Home and search entry: Globe's search pill (`components/public-experience/search-pill.tsx`, `components/search-bar.tsx`) accepts free text and routes it to `/search?text=…&tags=…` after `parseIntent`. The map stays optional; list view works without it (already true in `app/search`).

### 2.2 Bookings: Globe inquiries, bookings and leadOffers vs. Old's state machine

| Capability | Globe | Old | Decision |
|---|---|---|---|
| Request with dates, party and pets | `inquiries.create` (idempotent, rules) | `bookings.request` | KEEP Globe |
| Accept, decline, withdraw | `inquiries.respond`; accept writes the block atomically | accept → guest confirm | KEEP Globe (one-step accept, as in FF) |
| Date change and cancellation negotiation | `bookings.propose`/`decide`/`recordAgreed`, `bookingChanges`, history `bookingEvents` | cancel only | KEEP Globe (stronger) |
| Calendar linkage and repair | `availabilityBlocks.inquiryId`, `bookings.repairCalendar`, `linkLegacyBlocks` | `booked` block | KEEP Globe |
| Rental tools, leases, e-sign, insurance | `rentalTools.ts`, `rentalDocs.ts`, `rocketSign.ts`, `insurance.ts` | none | KEEP Globe |
| Housing-request lead offers | `housingRequests.ts`, `leadOffers.ts`, `lib/leadOffers.ts` | `messages.startFromHousingRequest` | KEEP Globe |
| Host special offer to a specific guest | none | `sendOffer` | EXTEND Globe (§1 7b) |
| Pending-request expiry | none | 48h `expireStale` | EXTEND Globe |
| Stay phase (upcoming, active, completed) | derived ad hoc (`reviewEnd`) | stored statuses plus crons | EXTEND with a pure derived helper |
| Address and check-in reveal after acceptance | none | `getById` gating | EXTEND |
| Cancellation policy | none | listing field + policy page | EXTEND (`listingDetails.cancellationPolicy` + legal page) |
| Total estimate | `conversations.termsAtStart.monthlyRateCents` snapshot; fees in `listingDetails.fees` | `totalEstimate` | EXTEND: compute a display-only estimate from `price` and `details.fees` in `lib/stays.ts`. No payment capture. |

Files for the booking extension:
- `convex/validators/bookings.ts`: add the `offered` and `expired` statuses and new `eventAction` literals `offer_sent`, `offer_accepted`, `offer_declined` and `expired`.
- `convex/inquiries.ts`: add `sendOffer` and `respondToOffer`.
- `convex/bookings.ts`: extend the `get` return.
- `convex/lib/bookings.ts`.
- `lib/stays.ts`.
- `convex/bookingEmails.ts`: new templates.
- `convex/crons.ts`: one line.
- UI: `app/dashboard/inquiries/[id]/page.tsx`, `app/dashboard/inquiries/page.tsx`, `app/account/stays/page.tsx`, `components/booking-inquiry.tsx`, plus an "offer" action in the messages thread side panel `components/conversation-details.tsx`.

Status-union changes touch every `switch` on inquiry status. Run `npx tsc --noEmit` to find them.

### 2.3 Messaging: Globe messages, inbox and messageTemplates vs. Old messages, quickReplies and realtime

Globe already has everything Old has except realtime typing and presence. Globe extras:
- block lists;
- folders with maintained counters;
- full-text message search;
- inbound email reply ingestion;
- signatures;
- thread context (inquiry and property side panel);
- rate and terms snapshot.

Old's system messages on booking transitions map to Globe's `bookingEvents`. Check whether `threadContext.inquiries` already renders them inline in the thread (**UNKNOWN**; I did not read `app/dashboard/messages/page.tsx` in detail). If they do not appear, add an inline event row in the thread from `bookings.events` instead of writing synthetic messages.

**Ably port:**
- `convex/realtime.ts`: an internal action to `publish` with Ably REST. No-op without `ABLY_API_KEY`.
- Schedule it from `messages.sendMessage` (`convex/messages.ts:35`, via `convex/lib/messaging.ts`) and from `markRead`.
- `app/api/realtime/token/route.ts`: verify the Better Auth session, resolve the Convex user, and get conversation IDs from a new internal query in `convex/inbox.ts` (participant index already exists). Capability `conversation:<id>` with subscribe and presence, publish limited to typing; TTL 1h.
- `lib/realtime.ts`: a client hook (`useConversationChannel`) for typing and presence. It degrades to hidden when the token returns 503.
- UI: a typing indicator and an online dot in `app/dashboard/messages/page.tsx` and `components/conversation-details.tsx`, using Globe motion classes.

### 2.4 Reviews

Globe (`convex/reviews.ts`, 881 lines; `reviewInvitations.ts`, `reviewNotices.ts`, `reviewEmails.ts`; `app/dashboard/reviews`, `app/dashboard/admin/reviews`) is more complete than Old (390 lines). It has property and traveler kinds, moderation, host response, flags, removal and replacement, and invitations bound to a stay or a verified email.

Old's only additions are blind reveal and sub-ratings. Recommendation: KEEP. P2: add blind reveal as a visibility gate in `convex/lib/reviews.ts` public projections only, so the moderation logic is not touched.

### 2.5 Admin consoles

| Console | Globe | Old | Action |
|---|---|---|---|
| Overview | `admin/page.tsx` + `analytics.getPlatformStats` | `admin.overview` (role, status, booking and waitlist counts plus 30-day series) | EXTEND: new bounded `convex/admin.ts` `overview` that reads Globe's `counters` table (`schema.ts:279`) where present |
| Users | `admin/users` + `adminAccounts.list/update` (paginated) | `listUsers`, `setUserRole`, `suspendUser`, `setVerification` | EXTEND: suspend and unsuspend with a reason; audit role changes. Verification stays with Globe `identity.review`. |
| Listings | `admin/listings` (uses unbounded `listings.getAll`) + `staff-listing-review.tsx` approve and reject | `adminList` paginated by status | EXTEND: replace `getAll` with a paginated `listings.adminList`; keep the staff review component |
| Reviews | `admin/reviews` | hide and unhide | KEEP Globe |
| Support and reports | `admin/support` (`support.queue`, case detail `dashboard/support/[id]`) | `reports` + `inbound` | KEEP Globe; do not port |
| Platform reports | `admin/reports` (legacy shadcn styling; unbounded queries) | n/a | EXTEND: restyle in Globe primitives; bound the queries |
| Bookings | none | `listBookings` | PORT as `admin/bookings` over `bookingInquiries` `by_listingId_and_status` (needs a `by_status_created` index) |
| Waitlist | none | list, invite, export CSV | PORT with §1 #6 |
| Audit log | none | `listAuditLog` | PORT with §1 #15 |

Navigation: add Bookings, Waitlist and Audit entries to `components/dashboard/navigation.ts` (the admin group starts around line 31).

### 2.6 Notifications

See the matrix row 7h. Write a new `notifications` table with shape `{userId, kind, title, body, href, read, createdAt}` and index `by_user_read_created`. Old `convex/lib/notify.ts` (42 lines) is a direct port.

Call sites in Globe:
- `convex/lib/bookings.ts` wherever `bookingEvents` is inserted;
- `convex/lib/messaging.ts` on send, coalesced per conversation;
- `convex/reviews.ts` `moderate` when approving;
- `convex/listings.ts` `approveListing`/`rejectListing`;
- `convex/support.ts` `reply`;
- `convex/housingRequests.ts` when a match is sent.

UI: a bell with unread count in `components/navbar.tsx` and the dashboard shell (`app/dashboard/layout.tsx`), plus `app/dashboard/notifications/page.tsx`.

### 2.7 Waitlist and Turnstile

Port `convex/waitlist.ts`:
- `join` action: Turnstile check, normalize, dedupe, rate limit, confirmation email through Globe `convex/emails.ts`.
- `stats`.
- the `waitlist` table.

Port `convex/lib/turnstile.ts`. Add a client widget component `components/turnstile.tsx` that loads `challenges.cloudflare.com` lazily (env `NEXT_PUBLIC_TURNSTILE_SITE_KEY`; hidden when unset).

`support.submitContact` is a mutation and cannot call fetch. Wrap it in a new action `support.submitContactVerified` that verifies, then runs the internal mutation. Point `app/contact/page.tsx` at the new action.

### 2.8 Legal

Missing pages:
- `/host-terms`
- `/community-guidelines`
- `/nondiscrimination` (fair housing)
- `/cancellation-policy`
- `/copyright` (DMCA)

Port their text from Old; the JSX structure is not reused. Render them in Globe's legal styling: the same `PublicFrame` + `account.css` classes used by `app/terms/page.tsx` and `app/privacy/page.tsx`.

Supporting changes:
- Add `lib/legal.ts` (registry) and drive `app/legal/page.tsx`, the footer `groups`, and the sitemap from it.
- The brand name in copy must be "globe". Old uses `SITE.name`, so check what `lib/site.ts` in Old resolves to before pasting.
- Have the client's counsel review the content. These are templates, not legal advice. Flag this to the user.
- The cancellation-policy page depends on §2.2 `cancellationPolicy`. Until that ships, word it as "the host's stated policy".
- Old `terms` is 523 lines against Globe's 146. Diff them section by section. Add booking, offers, reviews, fair housing references, DMCA and Turnstile/rate-limit acceptable-use clauses to Globe `terms` without changing its layout.

### 2.9 SEO and agent surface

- Add `app/robots.ts`: disallow `/dashboard`, `/account`, `/onboarding` and `/api`.
- Add `app/sitemap.ts`: static pages, legal registry, cities (`lib/cities.ts`), guides, and active listings through a bounded public query (`publicId`).
- Listing page:
  - Split `app/listings/[id]/page.tsx` into a server `page.tsx` and a client `listing-client.tsx`. Move the current body verbatim.
  - `generateMetadata` and JSON-LD (`Accommodation`/`Apartment`/`House`, `PostalAddress` at city level only, never the street address) use `fetchQuery(api.listings.getById)`. Globe's `getById` returns public projections (`convex/lib/publicListingDetail.ts`).
  - Wrap the fetch in a timeout so a slow backend never blocks render (pattern: Old `app/listings/[id]/data.ts` `withTimeout`).
- Add `Organization` and `WebSite` + `SearchAction` JSON-LD in `app/layout.tsx`.
- `/api/v1`:
  - `GET /api/v1/search?q=` runs `parseIntent` then `api.search.listings`.
  - `GET /api/v1/listings/:id` returns the public projection.
  - `POST /api/v1/intent` returns `{filters, tags, chips}`.
  - Rate limit by IP hash through a Convex mutation, or use the Vercel/Cloudflare WAF (**decide**).
  - CORS read-only.
- `public/openapi.json` (rewrite it for Globe's field names) and `public/llms.txt`.

### 2.10 Mux

- Port `convex/media.ts` (253 lines) and the `listingVideos` table. Replace Old's `requireListingOwner` with Globe's owner check: `listing.landlordId === user._id`, or admin.
- Add a `/mux/webhook` route to Globe `convex/http.ts`.
- Add `@mux/mux-node` (server) and `@mux/mux-player-react` (lazy).
- UI:
  - a video section in the listing edit page, `app/dashboard/landlord/listings/[id]/edit/page.tsx`, as a new component `components/listing-video-editor.tsx`;
  - a player in the listing gallery area through a new `components/listing-video.tsx`, lazy loaded.
- Moderation: a new or changed video should set `approvalStatus` pending, consistent with Globe's photo-change behaviour (**UNKNOWN** whether photo changes trigger re-review in Globe; check `listings.update` at `convex/listings.ts:188`).

## 3. Explicitly NOT porting from 3f6a066

- All UI: `app/**` pages and `components/**`, plus `app/dev/gallery`, `app/template.tsx` and `app/how-it-works` (Globe has its own `components/how-it-works.tsx`).
- `convex/bookings.ts`, `messages.ts`, `reviews.ts`, `listings.ts`, `users.ts`, `availability.ts`, `housingRequests.ts`, `saved*.ts`, `payments.ts`/`creem.ts`, `analytics.ts`, `files.ts` and `referrals.ts`. Globe's versions are equal or stronger and covered by tests. Old's schema is incompatible: `conversationKey`, a different `bookings` table, etc.
- `convex/inbound.ts` and `reports.ts`: Globe `support.ts` covers them.
- `convex/quickReplies.ts`: Globe `messageTemplates.ts` covers it.
- `convex/lib/auth.ts`: Globe has its own, and it moves to Better Auth.
- Old motion tokens: Globe has `ui-system/motion.css`.

## 4. Prioritized port list

P0 is required for client delivery, P1 is requested features, P2 is polish.

| Pri | Item | Section |
|---|---|---|
| P0 | Security headers, remove root `force-dynamic`, bound admin `getAll` queries | 1 #16, #17 |
| P0 | Legal pages (5 new + index + footer + terms additions) | 2.8 |
| P0 | Generic rate limiter applied to messages, inquiries and public forms | 1 #14 |
| P0 | Tag taxonomy + deterministic intent search (no map needed) | 2.1 |
| P0 | Waitlist page + backend + Turnstile | 2.7 |
| P0 | Admin: suspension, audit log, waitlist console, paginated listings and users, restyled reports page | 2.5 |
| P1 | Booking extensions: special offers, expiry, check-in and address reveal, cancellation policy, phase helper | 2.2 |
| P1 | In-app notifications (table, bell, page, call sites) | 2.6 |
| P1 | Ably typing and presence | 2.3 |
| P1 | Mux listing video | 2.10 |
| P1 | robots, sitemap, listing SSR metadata and JSON-LD | 2.9 |
| P1 | `/api/v1`, `openapi.json`, `llms.txt` | 2.9 |
| P2 | Multi-listing host calendar + iCal export | 1 7d |
| P2 | Blind review reveal; sub-ratings | 2.4 |
| P2 | Admin bookings console | 2.5 |
| P2 | CSP (report-only, then enforce) | 1 #16 |

## 5. File-ownership groups for parallel build

**Shared hotspots** are files that several groups need. Each one has exactly one owner. Other groups send their additions to that owner, or land them in a fixed order, so that no two engineers edit the same file at once:
- `convex/schema.ts`: **owner S**. Each group writes its table and field definitions in its own `convex/validators/<domain>.ts` file. S merges them into `schema.ts` once, up front. All new fields are `v.optional`.
- `convex/crons.ts` and `convex/http.ts`: **owner S**, who appends lines on request.
- `next.config.ts`, `app/layout.tsx`, `package.json` and the lockfile: **owner H**.
- `convex/lib/auth.ts`, `convex/users.ts`, `middleware.ts`, `convex/auth.config.ts`, `app/(auth)/**`, `app/providers.tsx`, `components/public-experience/auth-context.tsx` and `convex/clerkContactWebhook.ts`: **Better Auth workstream only**. Suspension enforcement in `requireUser` is a 3-line change handed to that workstream.
- `components/dashboard/navigation.ts` and `components/navbar.tsx`: **owner E** for admin nav entries and **owner D** for the bell. Sequence them D then E, or have E own both.
- `components/footer.tsx`: **owner F**.

| Group | Scope | Owns (create or edit) | Depends on |
|---|---|---|---|
| **S: Schema and integration** | Merge new tables and fields; crons and HTTP routes; regenerate `_generated` | `convex/schema.ts`, `convex/crons.ts`, `convex/http.ts`, `convex/_generated/*` | Validator files from A, B, D, E, G, F |
| **A: Search and taxonomy** | §2.1 | new `lib/taxonomy.ts`, `lib/intent.ts`, `tests/intent.test.ts`, `tests/taxonomy.test.ts`; edits to `lib/search.ts`, `lib/search-options.ts`, `lib/guided-search.ts`, `convex/validators/search.ts`, `convex/search.ts`, `convex/lib/search.ts`, `convex/guidedSearch.ts`, `convex/listings.ts` (tags and searchText in create and update, `adminList`, bounded `getAll`), `components/search-bar.tsx`, `components/public-experience/search-pill.tsx`, `components/listing-filters.tsx`, `components/applied-search-summary.tsx`, `components/listing-details-editor.tsx` (tag picker section only), `components/listing-card.tsx`, `app/search/**` | S (listing fields + index) |
| **B: Booking lifecycle** | §2.2, §1 7d | `convex/validators/bookings.ts`, `convex/validators/listingDetails.ts` (checkIn and cancellationPolicy), `convex/inquiries.ts`, `convex/bookings.ts`, `convex/lib/bookings.ts`, `convex/bookingEmails.ts`, `convex/availability.ts`, `convex/calendarFeeds.ts` (export), `lib/stays.ts`, `lib/listing-details.ts`, `components/booking-inquiry.tsx`, `components/availability-calendar.tsx`, `components/calendar-feeds.tsx`, `components/conversation-details.tsx` (offer action), `app/dashboard/inquiries/**`, `app/account/stays/**`, new `app/dashboard/landlord/calendar/**`, `tests/bookings.test.ts`, `tests/inquiries.test.ts`, `tests/stays.test.ts` | S; D's `notify()` (stub is fine) |
| **C: Realtime messaging** | §2.3 | new `convex/realtime.ts`, `app/api/realtime/token/route.ts`, `lib/realtime.ts`, `components/typing-indicator.tsx`; edits to `convex/messages.ts`, `convex/lib/messaging.ts`, `convex/inbox.ts` (internal ids query), `app/dashboard/messages/page.tsx`, `components/message-composer-tools.tsx` | Better Auth session helper for the token route; H for the `ably` dependency |
| **D: Notifications** | §2.6 | new `convex/notifications.ts`, `convex/lib/notify.ts`, `convex/validators/notifications.ts`, `app/dashboard/notifications/**`, `components/notification-bell.tsx`; edits to `components/navbar.tsx`, `app/dashboard/layout.tsx`. Call sites in other groups' files are added by **those** groups (B, C, E, A) using D's exported `notify()`. | S. Ships `notify()` first (day 1). |
| **E: Admin, trust and safety** | §2.5, §1 #15, #18, #14 | new `convex/admin.ts`, `convex/lib/audit.ts`, `convex/lib/rateLimit.ts`, `convex/validators/admin.ts`, `app/dashboard/admin/{audit,waitlist,bookings}/**`; edits to `app/dashboard/admin/{page,users,listings,reports}/page.tsx`, `convex/adminAccounts.ts`, `convex/analytics.ts`, `components/dashboard/navigation.ts`, `components/staff-listing-review.tsx`. Applies `rateLimit` inside `convex/support.ts`. Hands B and C a one-line `rateLimit` call for `inquiries.create` and `messages.sendMessage`, or edits those after B and C merge. | S; the Better Auth stream for `requireUser` suspension |
| **F: Public, legal, waitlist and SEO** | §2.7, §2.8, §2.9 | new `app/{host-terms,community-guidelines,nondiscrimination,cancellation-policy,copyright,waitlist}/page.tsx`, `lib/legal.ts`, `app/robots.ts`, `app/sitemap.ts`, `app/api/v1/**`, `public/openapi.json`, `public/llms.txt`, `convex/waitlist.ts`, `convex/lib/turnstile.ts`, `components/turnstile.tsx`, new `app/listings/[id]/listing-client.tsx`; edits to `app/legal/page.tsx`, `app/terms/page.tsx`, `app/contact/page.tsx`, `components/footer.tsx`, `app/listings/[id]/page.tsx` (server split only), `convex/support.ts` (`submitContactVerified` action, coordinated with E) | S; A's `lib/intent.ts` for `/api/v1` |
| **G: Mux video** | §2.10 | new `convex/media.ts`, `convex/validators/media.ts`, `components/listing-video-editor.tsx`, `components/listing-video.tsx`; edit `app/dashboard/landlord/listings/[id]/edit/page.tsx`. F embeds `<ListingVideo/>` in `listing-client.tsx` after the split, or G does it after F merges. | S (table + `/mux/webhook` route); H (dependencies) |
| **H: Platform hardening** | §1 #16, #17 | `next.config.ts`, `app/layout.tsx` (`force-dynamic` removal, JSON-LD Org/WebSite), `package.json`/lock (ably, mux, any Turnstile lib), per-route `dynamic` exports where needed | none. Lands first. |

Suggested merge order:
1. **Day 1:** H, then S with stub validators, then D's `notify()` stub.
2. **In parallel:** A, B, C, E, F and G.
3. **Integration:** F embeds the video, call sites are wired to `notify()`, then rate-limit call sites are added.
4. Run `npx tsc --noEmit` and `npx vitest run` after each merge (baseline 506 tests).

## 6. Unknowns and risks

- Whether booking events already render inside message threads (`threadContext`, messages page): **UNKNOWN**; verify before building §2.3 event rows.
- Whether `applyAccountRole` (`convex/lib/accountRoles.ts`) writes any audit record: **UNKNOWN**.
- Whether listing edits to media trigger re-approval in Globe: **UNKNOWN** (affects Mux moderation).
- Anonymous housing-request submission path (Turnstile placement): **UNKNOWN**.
- None of Ably, Mux, Turnstile, Convex cloud or the AI gateway can be exercised in this sandbox (network blocked). All integrations must be env-gated and tested with mocks (convex-test), matching Globe's existing practice (for example, the provider mocks in `docs/guided-search.md`).
- Legal text is template content and needs counsel review before the client launches.
- Status-union changes (`offered`, `expired`) ripple into `travelerDashboard.ts`, `ownerTasks.ts`, `threadContext.ts`, `responsiveness.ts` and `marketInsights.ts`. Group B owns finding them with tsc; those files may need small edits outside B's list, which should be coordinated through S.
