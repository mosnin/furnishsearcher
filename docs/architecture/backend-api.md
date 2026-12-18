# Backend API reference (Convex)

Generated from the backend build and review reports. Source of truth is `convex/*.ts`.


---

# Core domain (build)

## Backend core: API reference, renames, tests and open issues

All 12 owned modules are rewritten. Both test files pass (22 tests: 21 in `tests/convex/core.test.ts` plus the harness test). `npx tsc --noEmit` shows no errors in `convex/`, `lib/` or `tests/`. The remaining errors are all in `app/` call sites that still use the old signatures; the frontend phase fixes those. `convex/_generated/api.d.ts` has been regenerated. There are no schema changes and nothing is committed.

### API reference
"Owner" means `requireListingOwner` (owner or admin). "Caller" means identity comes from `ctx.auth`. No authority-granting id arguments remain.

**users** (`/home/user/furnishsearcher/convex/users.ts`)
- **`me`** query `{}` → the caller's full user doc, or null.
- **`getByClerkId`** query `{clerkId}` → compatibility shim. It returns the caller's own doc only when `clerkId` matches `identity.subject`, otherwise null.
- **`store`** mutation `{referralCode?}` → `Id<"users">`. Auth required.
  - Upserts name, email and avatar from identity. New users get role `tenant`, `onboarded:false` and `emailNotifications:true`.
  - Promotes to admin when the email is in `ADMIN_EMAILS` and `identity.emailVerified !== false`, and writes an audit row (`user.promote_admin_bootstrap`). This runs on create and on later syncs.
  - On first create it schedules a welcome email through `internal.mailer.send` and applies the referral code. A bad code never blocks sign-up.
  - `lastActiveAt` is written at most once an hour, and the row is not written at all when nothing changed.
- **`setMyRole`** mutation `{role: tenant|landlord}` → `{role}`. Caller only; admins are refused. Audited.
- **`completeOnboarding`** mutation `{role, firstName?, lastName?, phone?, city?, state?, occupation?, bio?}` → user doc. Sets `onboarded:true`; an admin keeps the admin role.
- **`updateProfile`** mutation `{firstName?, lastName?, displayName?, phone?, city?, state?, zip?, hometown?, occupation?, company?, bio?, petInfo?, petPhoto?, profilePhoto?, languages?}` → user doc.
  - Caller only. No `*Verified` arguments are accepted.
  - Every field has a length limit. An empty string clears the field.
  - Photo fields take a storage ID (resolved to a URL) or an https URL only.
  - Changing the phone number resets `phoneVerified`.
- **`updateNotificationPrefs`** mutation `{emailNotifications}`. Caller only.
- **`getPublicProfile`** query `{userId}` → `publicUser` + `languages` + `{activeListingCount, reviewCount, reviewAvg}`. Returns null for suspended users. Public.
- **`getById`** query `{id}` → the `publicUser` projection, or null. Public.

**listings** (`/home/user/furnishsearcher/convex/listings.ts`)
- **`create`** mutation → `Id`. Caller must be a landlord or admin; rate-limited to 20 per day.
  - Takes all the old fields plus `tags?, lat?, lng?, maxGuests?, maxStay?, securityDeposit?, cleaningFee?, cancellationPolicy?, houseRules?, checkInInstructions?`. There is no `landlordId` argument.
  - Validates every field. State is normalized to its two-letter code, and `propertyType` must be in the taxonomy list.
  - Photos (1 to 30) are https URLs or storage IDs.
  - Tags are `sanitizeTags(host tags + deriveSystemTags)`. `searchText` comes from `buildSearchText`. Status starts as `pending`.
- **`update`** mutation `{id, ...same fields optional}` → `{id, status, resubmittedForReview}`. Owner or admin.
  - Recomputes `tags` and `searchText`.
  - When a non-admin changes title, description, photos or address on an active or inactive listing, it goes back to `pending` and `approvedAt` is cleared.
  - A non-admin editing a rejected listing resubmits it as `pending`.
  - Admin edits to someone else's listing are audited.
- **`publish`** mutation `{id}`. Owner only. Allows only inactive → active, and only when `approvedAt` is set.
- **`unpublish`** mutation `{id}`. Owner only. Allows only active → inactive.
- **`deleteListing`** mutation `{id}`. Owner only.
  - Refuses if a booking is `confirmed` or `active` (checked via `by_listing_status`).
  - Cascades `savedListings`, `availabilityBlocks`, `listingViews` and `listingVideos` in batches of 200, rescheduling `internal.listings.cascadeDelete` when more remain.
  - Audited when an admin deletes someone else's listing.
- **`approveListing`** mutation `{id}` → `{status, alreadyApproved}`. Admin only.
  - Allows pending or rejected → active and sets `approvedAt`. Audited.
  - Notifies the landlord in-app and by email.
  - Schedules `internal.emails.sendSavedSearchAlerts` on the first approval only (`alertsSentAt`).
- **`rejectListing`** mutation `{id, reason}`. Admin only; `reason` is required (max 1000). Stores `rejectionReason`, writes an audit row and notifies the landlord with an email that includes the reason.
- **`adminList`** query `{status?, paginationOpts}` → paginated full docs (minus `searchText`) plus `landlord {_id, name, email}`. Admin only.
- **`getById`** query `{id}` → `null | detail`.
  - Non-active listings are visible only to the owner or an admin.
  - The detail is the card fields plus description, zip, amenities, status, stay terms, `landlordId`, `host` (`publicUser` + host stats), `video` (`{playbackId, aspectRatio, durationSec}` or null) and `viewer {isOwner, isAdmin, canSeeAddress}`.
  - `address` and `checkInInstructions` are included only for the owner, an admin, or a guest with a confirmed, active or completed booking.
  - The owner and admins also get `rejectionReason`, `approvedAt` and `featuredUntil`.
- **`getForEdit`** query `{id}` → full doc. Owner only.
- **`myListings`** query `{}` → the caller's listings in every status, including `rejectionReason` (max 200).
- **`byLandlordPublic`** query `{landlordId}` → active cards (max 50). Public.
- **`search`** query `{intent: intentValidator, page?, pageSize?, bounds?: {north, south, east, west}}`. Public. `page` is 1-based; `pageSize` defaults to 24, max 48. Returns:
  - `results`: card projections.
  - `total`, `page`, `pageSize`, `hasMore`.
  - `facets: {tags: top 12 [{id, count}], propertyTypes: [{type, count}]}`.
  - `approximate`: true when the 300-row candidate cap was hit.
  - The card shape is `{_id, title, city, state, price, bedrooms, bathrooms, propertyType, photos (first 5), petFriendly, utilitiesIncluded, parkingIncluded, tags, featured, lat, lng, ratingAvg, ratingCount, minStay, availableFrom}`. Cards use `_id`, not `id`.
- **`searchByQuery`** query `{q, page?, pageSize?}` → `{intent, ...the same result shape}`. Runs `parseIntent` on the server.
- **`getFeatured`** query `{}` → up to 8 cards: active listings via `by_featured` with `featuredUntil > now`, padded with the newest active listings.
- **`getTagCounts`** query `{}` → `{tags: [{id, count}], sampleSize, approximate}`, over the newest 500 active listings.
- **`recordView`** mutation `{listingId, sessionKey}` → `{counted}`.
  - `sessionKey` must be 8 to 100 characters of `[A-Za-z0-9_-]`.
  - Only active listings count; owners' own views are skipped.
  - Rate limit is one count per session per listing per hour; when it trips, the call quietly returns `counted: false`.
  - It increments the daily `listingViews` row and never patches the listing doc.

The intent argument accepts every `SearchIntent` field. All are optional except `tags`. It is passed through `sanitizeIntent`.

How search works:
1. If the query has text, tags or a property type, it runs the `search_text` index filtered by `status`, `state` and `propertyType`, taking 300.
2. Otherwise it reads by `by_status_city` (when a city is given and has hits), then `by_status_state`, then `by_status_created` descending, taking 300 each time.
3. Remaining filters run in memory: city (case-insensitive), price range, bedrooms, bathrooms, the three booleans, stay length within `[minStay, maxStay]`, and bounds. Bounds only apply to listings that have lat/lng; listings without coordinates are kept.
4. Fallback: if the text path returns nothing after filtering and the intent has state, city, property type or tags, it re-reads through step 2. Tags then rank the results rather than filter them. If the only scope is tags, at least one tag must match.
5. Score is tag overlap × 10, plus up to 5 for position in the text results, plus 3 if featured. `sort` (`price_asc`, `price_desc`, `newest`) overrides the score.

**saved** (`/home/user/furnishsearcher/convex/saved.ts`). All caller-scoped.
- **`save`** `{listingId}`. Active listings only; at most 500 saves; rate-limited.
- **`unsave`** `{listingId}`.
- **`isSaved`** `{listingId}` → boolean.
- **`mySavedIds`** `{}` → `Id[]`.
- **`getSaved`** `{}` → `[{_id, listingId, savedAt, available, listing: card | null}]` (max 200). Listings that are no longer active come back with `listing: null`.

**savedSearches** (`/home/user/furnishsearcher/convex/savedSearches.ts`). Owner-only.
- **`save`** `{name, intent, emailAlerts?}`. Stores `q` (from `intent.raw`), city, state, propertyType, tags, minPrice, maxPrice, bedrooms and petFriendly. Max 25 per user.
- **`remove`** `{id}`, **`updateSavedSearch`** `{id, name?, intent?, emailAlerts?}`, **`toggleEmailAlerts`** `{id, enabled}`.
- **`getMine`** `{}` → rows plus a reconstructed `intent`.

**analytics** (`/home/user/furnishsearcher/convex/analytics.ts`)
- **Public market queries**, each computed over the newest 500 active listings: **`getPricesByCity`**, **`getPlatformStats`** (adds `approximate`), **`getPropertyTypeDistribution`**, **`getTopAmenities`**. I used 500 rather than 1000 to stay under the 8 MiB read limit.
- **`getListingStats`** `{days?}` (1 to 90, default 30) → null when signed out, else `{days, totalListings, activeListings, pendingListings, views, inquiries, inquiriesInRange, saves, avgPrice, bookings: {status: count}, viewsByDay: [{day, views}], approximate}`. Caller's listings only.
- **`getListingPerformance`** `{days?}` → `[{_id, title, status, price, createdAt, views, inquiries, inquiriesInRange, saves, bookings}]`. Caller's listings only.
- Sources are real rows only: `listingViews`, `conversations.by_landlord`, `savedListings.by_listing` and `bookings.by_listing`. Caps: 40 listings, 100 saves or bookings per listing, 1000 conversations; `approximate` is set when a cap is hit.

**files** (`/home/user/furnishsearcher/convex/files.ts`)
- **`generateUploadUrl`** mutation. Auth required; 60 per hour per user.
- **`getUrl`** is now a query `{storageId: v.id("_storage")}`. Public.
- **`deleteFile`** mutation `{storageId}` → `{deleted}`.
  - Admins can delete any file (audited).
  - Anyone else must prove ownership by reference: the file is their profile or pet photo, or a photo on one of their listings. That reference is removed along with the file.

**availability** (`/home/user/furnishsearcher/convex/availability.ts`)
- **`getByListing`** `{listingId}`.
  - Public callers get `[{startDate, endDate, type}]`, and only for active listings.
  - The owner or an admin gets full rows including notes.
  - Only blocks that are current or in the future are returned (max 200).
- **`addBlock`** `{listingId, startDate, endDate, note?}`. The `type` argument is removed: hosts can only add `unavailable` blocks.
- **`updateBlock`** `{id, startDate?, endDate?, note?}`.
- **`removeBlock`** `{id}`.
- All writes are owner-only. They require start < end, a span of at most 400 days, not entirely in the past, and at most 3 years ahead. `booked` blocks and blocks tied to a booking cannot be edited.

**housingRequests** (`/home/user/furnishsearcher/convex/housingRequests.ts`)
- **`create`**: the caller's own request. All fields are validated, at most 5 open requests per user, rate-limited.
- **`close`** `{id, fulfilled?}`: owner or admin.
- **`getMine`** `{}`.
- **`getOpen`** `{paginationOpts, state?, city?}`: landlords and admins only. Each row has the request fields plus `requester {firstName, city}`. No `userId` is returned.

**referrals** (`/home/user/furnishsearcher/convex/referrals.ts`)
- **`getOrCreateCode`** mutation `{}`: random 8-character code, checked against both `by_code` and `by_referral_code`, retried up to 8 times.
- **`getMyStats`** query `{}` → `{code, totalReferrals, converted, referrals: [{_id, status, createdAt, convertedAt, firstName}]}`.

**payments** (`/home/user/furnishsearcher/convex/payments.ts`)
- **`billingStatus`** query → `{enabled}`. New.
- **`getActiveSubscription`** `{}` and **`getPaymentsByUser`** `{}`: self only.

**creem** (`/home/user/furnishsearcher/convex/creem.ts`)
- **`createSubscriptionCheckout`** `{plan, successUrl?, cancelUrl?}` and **`createFeatureListingCheckout`** `{listingId, successUrl?, cancelUrl?}`.
- The user comes from identity, the email from the user doc, and listing ownership is checked.
- Redirect URLs must have the same origin as `APP_URL`; relative paths are allowed.
- Missing product env vars or `CREEM_API_KEY` give a clear "not configured" error; there are no placeholder product IDs any more.
- Provider errors are logged on the server and shown to the user generically.

### Internal functions other modules can call
- **`internal.listings.expireFeatured`** `{}` → `{cleared}`. Clears listings where `featuredUntil < now`, 200 per batch, rescheduling itself if more remain. This is the cron target.
- **`internal.listings.cascadeDelete`** `{listingId}`.
- **`internal.listings.getForAlert`** `{listingId}`.
- **`internal.listings.backfillSearchText`** `{cursor?, batchSize?, force?}`. Run it with `npx convex run listings:backfillSearchText '{}'`. It pages through the table, rescheduling itself. It fills `tags` and `searchText` and normalizes `state` to two-letter codes, which the search index's `state` filter depends on. **This must run once on existing data**; until it does, legacy rows only show up through the fallback path.
- **`internal.savedSearches.alertMatchesPage`** `{listingId, paginationOpts}` and **`internal.savedSearches.markAlerted`** `{ids}`.
- **`internal.emails.sendSavedSearchAlerts`** `{listingId}` (action): pages through matches and sends one email per user.
- **`internal.emails.sendNewMessageNotification`**: same arguments as before, now an internal mutation that schedules the mailer. Kept so `messages.ts` keeps working.
- **`internal.referrals.applyReferralCode`** `{code, newUserId}` and **`internal.referrals.markConverted`** `{referredUserId}`. Nothing calls `markConverted` yet; the bookings owner could call it on a first completed booking.
- **`internal.payments`**: `recordPendingCheckout`, `checkoutContext` (new), `resolveUserId`, and the existing webhook helpers (`findWebhookEvent`, `recordWebhookEvent`, `applyCheckoutCompleted`, `upsertSubscription`, `patchSubscriptionStatus`, `findUserByClerkId`, `findPaymentByCheckoutId`). Names are unchanged for `http.ts`.
- **Plain TypeScript exports** from `convex/listings.ts`: `listingCard`, `hostStats`, `matchesIntentFilters`, `tagOverlap`, `runSearch`, `intentValidator`, `boundsValidator`, `cleanString`, `checkNumber`, `resolvePhoto`, `utcDay`, `isFeaturedNow`. `convex/referrals.ts` exports `applyReferral(ctx, code, userId)`.

### Env vars
- `ADMIN_EMAILS`
- `APP_URL`, falling back to `NEXT_PUBLIC_APP_URL`
- `RESEND_API_KEY` and `EMAIL_FROM` (through the mailer)
- `CREEM_API_KEY`, `CREEM_PRODUCT_LANDLORD_PRO`, `CREEM_PRODUCT_LANDLORD_PREMIUM`, `CREEM_PRODUCT_TENANT_PLUS`, `CREEM_PRODUCT_FEATURE_LISTING`

### Renamed or removed (frontend needs updating)
- **users:** removed `getOrCreate` (use `store`), `getAll` and `updateRole` (admin user management belongs in `admin.ts`). `getByClerkId` is kept as a self-only shim. `getById` now returns the `publicUser` projection.
- **listings:**
  - Removed `getAll` (use `adminList`), `getByLandlord` (use `myListings` or `byLandlordPublic`) and `incrementViews` (use `recordView`; the old `{id}` argument has no session key to rate-limit on).
  - `create` no longer takes `landlordId`.
  - `rejectListing` now requires `reason`.
  - `search` arguments are now `{intent, page, pageSize, bounds}` and the result is an object, not an array.
  - `getById` returns `host` instead of `landlord`.
  - `getFeatured` returns card projections.
- **saved:** `save`, `unsave`, `isSaved` and `getSaved` drop `tenantId`. `getSaved` returns a new shape.
- **savedSearches:** `getByUser` becomes `getMine`. `save` now takes `{name, intent, emailAlerts}` instead of flat fields. `updateSavedSearch` takes `{name, intent, emailAlerts}`.
- **analytics:** `getListingStats` and `getListingPerformance` drop `landlordId`, take `{days?}`, and return new shapes.
- **files:** `getUrl` is now a query taking a storage ID.
- **availability:** `addBlock` drops `type`; `updateBlock` drops `type`.
- **housingRequests:** `create` drops `userId`. `getByUser` becomes `getMine`. `getOpen` is paginated and hosts-only.
- **referrals:** `getOrCreateCode` drops `userId`. `getReferralStats` becomes `getMyStats`. `applyReferralCode` and `markConverted` are now internal.
- **emails:** removed `sendWelcomeEmail` and `sendContactEmail` (contact moves to `inbound.ts`), and the `sendListingApprovedEmail` / `sendListingRejectedEmail` senders (replaced by `notify`). The `"use node"` Resend SDK import is gone, so the `resend` package in `package.json` is now unused.
- **payments:** `getActiveSubscription` and `getPaymentsByUser` take no arguments. `recordPendingCheckout` and `resolveUserId` are now internal.
- **creem:** both actions drop `userId` and `customerEmail`. `successUrl` is now optional.

### Tests
`npx vitest run tests/convex/` gives 22/22 passing. The 21 in `core.test.ts` cover:
- **Users and referrals:** `store` create, upsert and `ADMIN_EMAILS` promotion with an audit row; referral applied on sign-up; `updateProfile` rejects verification flags and bad photo URLs; `setMyRole` refuses admin; public projections hide PII.
- **Listings:** tenants cannot create; pending and PII are hidden in `getById`; a landlord cannot self-approve (publish on pending throws); admin approval audits and notifies; content edits go back to review; reject requires a reason; delete cascades; `recordView` rollups and rate limit.
- **Search:** "rustic winter cabin in Arizona" returns the Arizona cabin first and excludes Colorado; the fallback path on rows without `searchText`; backfill; price and bed filters and pagination; pending listings never appear.
- **Saved and saved searches:** saved-listing authz; saved-search authz; alert matching plus the end-to-end scheduled alert pipeline.
- **Other modules:** housing-request projection and host-only access; availability note hiding; host analytics; files and payments auth; `expireFeatured`.

### Open issues
1. **Bookings on deleted listings:** `deleteListing` only refuses when bookings are confirmed or active. Requested, offered or accepted bookings, plus conversations, messages, reviews and payments, keep pointing at the deleted listing. The bookings owner should cancel or expire open bookings on delete, or we switch to soft delete.
2. **File ownership:** `deleteFile` can only prove ownership by reference, because the schema has no `uploads(uploaderId, storageId)` table. Files uploaded and then abandoned before saving become orphans. Photos removed in `listings.update` are not garbage-collected either.
3. **View rate-limit rows:** `recordView` creates one `rateLimits` row per session per listing. A cleanup cron for stale `rateLimits` rows would help; crons belong to the other engineer.
4. **Admin promotion:** promotion accepts an identity whose email-verified claim is absent. For the strictest setup, add `email_verified` to the Clerk JWT template.
5. **Billing not redesigned (out of scope):**
   - `applyCheckoutCompleted` overwrites the remaining featured time.
   - It ignores the webhook amount.
   - `upsertSubscription` never updates the plan.
6. **Availability overlaps:** `availability.addBlock` does not check for overlapping blocks.
7. **Audit docs:** I did not edit the files in `docs/audit/`. Most findings for my files in `convex-backend.md`, and the backend findings in `admin.md` and `dashboards.md`, are addressed by this work. The `http.ts` findings belong to the other engineer.

---

# Bookings, messaging, admin, integrations (build)

## Backend engineer 2: done

**Status:** every module I own is built. `npx tsc --noEmit` shows no errors in my files: `convex/*` (mine), `convex/lib/*`, `tests/*` and `app/api/realtime`. The remaining tsc errors are all in `app/` pages that still call old or renamed APIs. Tests: `tests/convex/bookings.test.ts` passes 12/12 and `tests/convex/admin.test.ts` passes 9/9. The whole `tests/convex` suite passes 43/43, including the other engineer's `core.test.ts`. I regenerated `api.d.ts` (32 modules). Nothing is committed.

The schema is unchanged.

**Two new files outside my list:**
- `convex/lib/conversations.ts`: the conversation model, shared by messages and bookings.
- `convex/lib/bookingRules.ts`: date and conflict rules, validation helpers, `listingCard`, `normalizeEmail`, `recomputeListingRating`.

Both are new and nothing else imports them.

### API reference
"auth" means `requireUser`, which also rejects suspended users. Queries return null or `[]` when signed out.

**bookings**
- **request** `{listingId, checkIn, checkOut, guests, pets, message}` → `bookingId`. Guest; listing must be active and not their own.
  - Dates: UTC midnight, not in the past, on or after `availableFrom`.
  - Stay length: `minStay`/`maxStay` measured in calendar months; `maxGuests`; pets only if `petFriendly`.
  - Rejected on overlap with any `availabilityBlocks` row or a confirmed/active booking, or if the guest already has an open request for that listing.
  - Rate limit 10/h.
  - `totalEstimate` = round(rate × nights/30) + `cleaningFee`. Expires in 48h.
  - Creates or reuses the conversation, posts a system message plus the guest's text message, and notifies the host in-app and by email.
- **confirm** `{bookingId}`: guest, from accepted/offered and not expired. Re-checks conflicts and writes a `booked` block with `bookingId`.
- **withdraw** `{bookingId}`: guest, from requested.
- **accept** `{bookingId, note?}`: host. Re-checks conflicts, sets a new 48h `expiresAt`, updates host response stats.
- **decline** `{bookingId, reason?}`: host.
- **sendOffer** `{conversationId, listingId, checkIn, checkOut, monthlyRate, message, guests?, pets?}` → `bookingId`.
  - Host must own both the listing and the conversation. Creates an `offered` booking for the conversation's tenant.
  - min/maxStay is not enforced for offers; `monthlyRate` must be 1..100000.
- **cancel** `{bookingId, reason}` (reason required): guest, host or admin. Works from confirmed/accepted/offered. Removes the booked block and sets `cancelledBy`; an admin cancel is audited.
- **getById** `{bookingId}`: participants or admin. Returns booking fields plus:
  - `myRole`, `listing` (card), `otherUser`/`guest`/`host` (publicUser), `houseRules`, `cancellationPolicy`
  - `address` and `checkInInstructions`: guest sees them only when confirmed/active/completed; host and admin always
  - `actions`: list from `["accept","decline","cancel","confirm","withdraw","review"]`
- **myTrips** `{group: "upcoming"|"past"|"pending"}`: guest's bookings plus listing card, `host`, `actions`.
- **hostReservations** `{group}`: host's bookings plus listing card, `guest`, `actions`.
- **hostPendingCount** `{}` → number.
- **bookedRanges** `{listingId}` → `[{start, end}]`. Public.
- **Internal (crons):** `expireStale`, `startStays`, `completeStays` (sets `reviewWindowEndsAt` = now+14d, emails both parties), `publishExpiredReviewWindows`.
- Every transition posts a system message and notifies the other party. Response stats are moving averages: `responseRate` moves 10% per event, and an expired request counts as a miss.

**messages**
- **startConversation** `{listingId, content}` → `{conversationId, messageId}`. Guest only, not on their own listing, listing must be active.
- **send** `{conversationId, content}` → `{messageId}`. Participants only.
  - Content is trimmed and must be 1..4000 chars; rate limit 30/min.
  - Schedules `internal.realtime.publish`.
  - Notifies in-app every time; email at most once per conversation per 15 min, checked against the `by_user` index and the notification link.
- **startFromHousingRequest** `{requestId, listingId?, content}`: landlord or admin; request must be open. Without `listingId` it uses the caller's first active listing.
- **markRead** `{conversationId}` → `{marked}`.
- **archive** `{conversationId, archived?}`.
- **list** `{archived?}`: up to 50 conversations, both roles merged, sorted by `lastMessageAt`. Each has `{_id, myRole, lastMessage, lastMessageAt, unread, archived, listing card, otherUser (publicUser), activeBooking}`.
- **get** `{conversationId}`: same shape, one conversation.
- **getMessages** `{conversationId, paginationOpts}`: newest first. Returns `{_id, senderId, content, createdAt, read, kind, bookingId, mine}`. Non-participants get an empty page.
- **unreadCount** → number, capped at 100.
- **myConversationIds** → `{userId, conversationIds}` (100 most recent).
- **Internal:** `myConversationIdsByClerk {clerkId}` and `backfillConversationKeys {conversationId?, cursor?}` (reschedules itself).
- Conversation model: `conversationKey` = `${listingId}:${tenantId}`, stored in `messages.conversationId`. Legacy rows are still readable and are migrated on first write or by the backfill. Realtime channel: `conversation:<conversations._id>`.

**reviews**
- **create** `{bookingId, rating, comment, cleanliness?, accuracy?, communication?, location?, value?}`: guest on a completed booking inside its review window, once per booking. Ratings are integers 1..5; comment 1..2000 chars.
- **reviewGuest** `{bookingId, rating, comment, wouldHostAgain?}`: host reviews the guest.
- Both are stored unpublished. Once both are in, or the window has passed (`internal.reviews.publishForBooking`), both are published and the listing's `ratingAvg`/`ratingCount` are recomputed.
- **hostRespond** `{reviewId, text}`: once, published reviews only.
- **byListing** `{listingId, paginationOpts}` and **byHost** `{hostId, paginationOpts}`: published, non-hidden, reviewer as publicUser.
- **getAverageRating** `{landlordId}`: bounded.
- **guestReputation** `{guestId}`: visible to the guest, admins, or a host who has had a booking from that guest; otherwise null.
- **pendingReviews** `{}`.
- **canReview** `{listingId}` → `{bookingId | null}`.
- **Internal:** `publishForBooking`, `recomputeListingRatingInternal`.

**notifications** (auth)
- **list** `{paginationOpts}`, **unreadCount** (capped at 100), **markRead** `{id}`, **markAllRead** → `{marked, more}` (batches of 200).

**quickReplies** (auth, max 30)
- **list**, **create** `{title ≤80, body ≤2000}`, **update** `{id, title?, body?}`, **remove** `{id}`.

**realtime**
- `internal.realtime.publish {conversationId, event, data}`: no-op without `ABLY_API_KEY`.
- Exported helpers: `conversationChannel`, `ablyEnabled`.
- `POST /api/realtime/token`:
  - 503 `{enabled:false}` when `ABLY_API_KEY` is unset.
  - 401 without Clerk auth; 403 if there is no Convex user or the user is suspended.
  - Otherwise returns an Ably TokenRequest: `clientId` = Convex user id, capability = the caller's 100 most recent `conversation:<id>` channels (subscribe/publish/presence), ttl 1h.

**media**
- **createVideoUpload** (action) `{listingId}` → `{enabled:false}` or `{enabled:true, uploadUrl, videoId}`. Owner or admin; max 3 non-errored videos per listing.
- **deleteVideo** (action) `{videoId}`: owner or admin. Deletes the Mux asset when one exists.
- **getForListing** `{listingId}` → `{enabled, videos}`. The public sees only ready videos on active listings; the owner sees everything.
- **Internal:** `checkUploadAllowed`, `checkVideoOwner`, `recordUpload`, `removeVideo`, `applyAssetCreated`, `applyAssetReady`, `applyErrored`.

**http**
- `/webhooks/creem`: accepts both the `{id, eventType, object}` and the legacy `{type, data}` envelopes. 503 if the secret is unset; 500 responses no longer echo error details.
- `POST /mux/webhook`: `mux-signature` HMAC with a 5-minute tolerance; 503 without the secret. Handles `video.upload.asset_created`, `video.asset.ready`, `video.asset.errored`, `video.upload.errored` and `video.upload.cancelled`.
- `GET /health`.

**waitlist**
- **join** (action) `{email, name?, role: guest|host|both, city?, source?, referredBy?, turnstileToken?}` → `{position, total, alreadyJoined}`. Checks Turnstile, then calls `internal.waitlist.joinInternal`: normalizes the email, dedupes, rate limits 5/h per email and 300/min globally, sends a confirmation email.
- **stats** → `{total, capped}` (capped at 5000).

**inbound**
- **submit** (action) `{kind: contact|affiliate|press|newsletter, name?, email, subject?, message?, meta?, turnstileToken?}` → `{ok}`.
  - Turnstile check; length caps; message required except for newsletter; rate limit 5/h per email.
  - Emails `SUPPORT_EMAIL` (if set) with reply-to set to the sender. Newsletter signups are deduped.
- **Internal:** `store`.

**reports**
- **create** `{targetType, targetId, reason, details?}` → `{reportId, duplicate}`. Auth; the target must exist; messages can be reported only by a participant; no self-reports. Deduped per reporter+target while the report is open; rate limit 10/h.

**admin** (`requireAdmin` everywhere; every mutation writes an audit row)
- **overview**: counts by user role, listing status, booking status, waiting waitlist, open reports and new inbound (each capped at 500, with a `capped` flag), plus a 30-day series of signups and listings.
- **listUsers** `{search?, role?, paginationOpts}`: includes email. An exact email uses the index; any other search is a substring match within each page.
- **setUserRole** `{userId, role}`: can't change your own role.
- **suspendUser** `{userId, reason}` and **unsuspendUser** `{userId, reason?}`.
- **setVerification** `{userId, identityVerified?, phoneVerified?}`.
- **listReports** `{status, paginationOpts}`: includes a target summary.
- **resolveReport** `{reportId, resolution, action?: hide_review|deactivate_listing|suspend_user|none, dismiss?}`.
- **hideReview** / **unhideReview** `{reviewId, reason?}`: recomputes the listing rating.
- **listWaitlist** `{status, paginationOpts}`, **inviteWaitlist** `{id}` (emails a `/sign-up?email=` link), **exportWaitlist** `{status?}` → `{columns, rows, truncated}` (max 5000 rows).
- **listInbound** `{kind, status, paginationOpts}`, **markInboundHandled** `{id}`.
- **listAuditLog** `{paginationOpts}`.
- **listBookings** `{status, paginationOpts}`.

**crons**
- `expireStale` every 15 min.
- Hourly: `startStays`, `completeStays`, `publishExpiredReviewWindows`, and `internal.listings.expireFeatured` (that reference typechecks now).

**Env vars I use:** `ABLY_API_KEY`, `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, `SUPPORT_EMAIL`, `APP_URL` / `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CONVEX_URL` (token route), `CREEM_WEBHOOK_SECRET`. `.env.example` is not mine, so I didn't edit it.

### Renamed or removed (frontend must update)
- **messages:**
  - `sendMessage` becomes `send` (new conversations go through `startConversation`).
  - `getConversations({userId})` becomes `list({})`.
  - `getMessages` now takes `{conversationId: Id<"conversations">, paginationOpts}` and returns newest first. The old version took a string id.
  - `markRead` now takes `{conversationId}`; the `userId` arg is gone.
  - The inbox link format is now `?conv=<conversations._id>`.
  - It no longer schedules `internal.emails.sendNewMessageNotification`; `notify()` and the mailer replace it.
- **reviews:**
  - `create` now requires `bookingId`; the `landlordId`/`reviewerId` args are gone.
  - `getByListing` becomes `byListing` (paginated); `getByLandlord` becomes `byHost` (paginated).
  - `getByReviewer` is removed.
  - `canReview` now takes `{listingId}` and returns `{bookingId}`.
  - `getAverageRating` keeps its name (now bounded).
- Notification and booking links point to `/dashboard/bookings/<id>` and `/dashboard/messages?conv=<id>`. Those pages don't exist yet.

### Open issues
1. **Counting is approximate at scale.** Admin overview counts, waitlist position and stats, and the per-status scans all use bounded `take(...)` with caps. Accurate numbers beyond the caps need counter docs or the aggregate component.
2. **Short pages.** `listUsers` substring search and `reviews.byListing`/`byHost` (which filter out hidden and unpublished reviews) can return pages with fewer rows than requested.
3. **Review-window publishing has a 3-day lookback.** It scans completed bookings by `checkOut` inside that lookback, so if the cron is down for more than 3 days some reviews stay unpublished until `publishForBooking` is run manually.
4. **Old dashboard and admin pages need rewiring** to the new APIs (this is where the app/ tsc errors come from).
5. **Creem idempotency still isn't atomic, and `pickSubStatus` still defaults to active.** Both are billing scope.
6. **Turnstile never receives the client IP**, because Convex actions don't have it. That field is optional.

I added "Resolution status" sections to `docs/audit/convex-backend.md`, `admin.md`, `dashboards.md` and `integrations-infra.md`.

Files are in /home/user/furnishsearcher:
- convex: bookings.ts, messages.ts, reviews.ts, notifications.ts, quickReplies.ts, realtime.ts, media.ts, waitlist.ts, inbound.ts, reports.ts, admin.ts, http.ts, crons.ts
- convex/lib: turnstile.ts, bookingRules.ts, conversations.ts
- app/api/realtime/token/route.ts
- tests/convex: bookings.test.ts, admin.test.ts

---

# Core domain (review fixes)

## Adversarial review of the backend core: findings, fixes and status

I found 12 real issues and fixed all of them. The implementer's report was accurate on the API surface. The holes were in authorization depth, a cron edge case, calendar windowing and webhook robustness. Nothing is committed and there are no schema changes.

### Issues found and fixed

1. **`convex/files.ts` `deleteFile` (authz hole, high).**
   - **Problem:** "Ownership by reference" was not ownership. Storage URLs are public, and `updateProfile` and `listings.update` accept any https URL. Any user could set their `profilePhoto` (or a listing photo) to someone else's storage URL, then call `deleteFile` and destroy that file, for example another host's listing photos.
   - **Fix:** Non-admins now only detach the file from their own profile and listings, returning `{deleted:false, detached:true}`. They throw if the file isn't attached to anything of theirs, or if detaching would leave a listing with zero photos. Only admins delete the stored file itself (audited), returning `{deleted:true, detached:false}`.
   - **Regression test:** added.

2. **`convex/listings.ts` `expireFeatured` (unbounded self-rescheduling loop).**
   - **Problem:** The range `eq(featured,true).lt(featuredUntil, now)` also matches rows where `featuredUntil` is undefined, because undefined sorts first in a Convex index. Those rows were skipped in the loop but still counted toward the 200-row batch. With 200 or more open-ended featured listings, the cron would reschedule itself forever.
   - **Fix:** The range is now `.gte("featuredUntil", 0).lt(now)`.
   - **Regression test:** added.

3. **`convex/listings.ts` `deleteListing` (state integrity).**
   - **Problem:** Only `confirmed` and `active` bookings blocked deletion. `requested`, `offered` and `accepted` bookings were left pointing at a deleted listing, and a guest could still try to confirm one.
   - **Fix:** Deletion now also refuses while any of those three statuses exist, with the message "Decline or withdraw them before deleting".
   - **Regression test:** added. This resolves part of open issue 1; conversations, reviews and payments still keep their references.

4. **`convex/listings.ts` `update` (stale system tags).**
   - **Problem:** Stored `tags` already contain system tags derived from amenities. Recomputing from `listing.tags` meant removing the "Pool" amenity left `feature:pool` behind.
   - **Fix:** System tags derived from the old document are stripped before re-deriving.
   - **Regression test:** added.

5. **`convex/listings.ts` `listingCard` (address PII leak through coordinates).**
   - **Problem:** Public cards (search, featured, saved, `byLandlordPublic`, `getById`) returned exact `lat`/`lng`, which reveals the street address that is supposed to be hidden.
   - **Fix:** Public coordinates are rounded to 2 decimals (about 1 km). `getById` returns exact `lat`/`lng` only when `canSeeAddress` is true (owner, admin, or a guest with a stay). The bounds filter still uses exact values on the server.
   - **Regression test:** added.

6. **`convex/listings.ts` `update` (moderation bypass).**
   - **Problem:** A host could move a live listing to a different city, state or ZIP without re-review; only title, description, photos and address triggered it.
   - **Fix:** `REVIEWED_FIELDS` now includes `city`, `state` and `zip`.

7. **`convex/availability.ts` `getByListing` (wrong windowing, hides bookings).**
   - **Problem:** The query read `startDate >= now - 401 days`, ascending, `take(200)`.
     - Booked blocks can run up to about 3 years (`MAX_STAY_DAYS`), so a current long stay that began more than 401 days ago was invisible, and the public calendar showed booked dates as free.
     - Past blocks also used up the 200 slots before future ones.
   - **Fix:** Two index reads:
     - Upcoming blocks: `startDate >= now - 1 day`, ascending, `take(200)`.
     - Still-running blocks that started earlier: desc `take(100)` over a lookback of about 3 years, keeping only those with `endDate >= cutoff`.
   - **Regression test:** added.

8. **`convex/housingRequests.ts` `create` (cap bypass).**
   - **Problem:** The open-request cap counted only within a `take(50)` window over all statuses. A user with 50 or more closed requests could exceed 5 open ones.
   - **Fix:** It now filters `status == "open"` on `by_user` and takes `MAX_OPEN_PER_USER`.

9. **`convex/payments.ts` `applyCheckoutCompleted` (webhook stuck on a deleted listing).**
   - **Problem:** It patched `payment.listingId` without checking that the listing exists. Patching a missing document throws, so the webhook fails and retries forever.
   - **Fix:** The listing is now checked first.
   - **Regression test:** added.

10. **`convex/payments.ts` `applyCheckoutCompleted` (open issue 5a).**
    - **Problem:** Each feature payment overwrote any remaining featured time.
    - **Fix:** Boosts now stack: `max(now, featuredUntil) + 30 days`.
    - **Regression test:** added.

11. **`convex/payments.ts` `applyCheckoutCompleted` (open issue 5b).**
    - **Problem:** The webhook's `amountCents` and `currency` were ignored, leaving the 2900-cent placeholder in place.
    - **Fix:** They are now stored when present.

12. **`convex/payments.ts` `upsertSubscription` (open issue 5c).**
    - **Problem:** On an existing subscription it never updated `plan` or `creemProductId`.
    - **Fix:** It now does.

13. **`app/api/realtime/token/route.ts` (spoofing).**
    - **Problem:** The token granted `publish` on `conversation:<id>`, which is the server-published channel for messages and booking events. Any participant could inject fake server-looking events.
    - **Fix:**
      - `conversation:<id>` is now subscribe + presence only.
      - Typing indicators go on a new `conversation:<id>:typing` channel with subscribe + publish.
    - **Frontend phase needs to know:** publish typing events on the `:typing` channel. No client uses Ably yet.

**Verified clean:**
- Every `internal.*` / `api.*` reference in `convex/` and `app/api` resolves to an existing export; this includes `http.ts` → `payments.*` and `crons` → `listings.expireFeatured`.
- No mutation calls `fetch`.
- Creem and the mailer degrade cleanly when their env vars are unset.
- Index names match `schema.ts`.
- No public projection exposes email, phone or clerkId.

### Remaining concerns (not fixed)
- **Suspended hosts:** their active listings stay visible in search and `getById`, with a `host` projection. Either `admin.suspendUser` should deactivate their listings, or search should filter them out.
- **`recordView`:** random session keys can still inflate views and create unbounded `rateLimits` rows. It needs a per-listing global cap and a cleanup cron (crons belong to the other engineer).
- **File cleanup:** detached and abandoned uploads become orphaned files. Fixing this properly needs an `uploads(uploaderId, storageId)` table, which is a schema change.
- **Deleted listings:** conversations, reviews and payments still reference them; soft delete is worth considering.
- **Admin promotion:** still accepts an absent `email_verified` claim; add it to the Clerk `convex` JWT template.
- **City search:** `by_status_city` is case-sensitive, so a lowercase city falls back to state or newest-first and can miss older listings in that city.
- **`availability.addBlock`:** still has no overlap check. This is harmless, since blocks only mark dates unavailable.
- **Photo URLs:** `resolvePhoto` accepts any https URL, which allows third-party tracking pixels. Restricting it to an allowlist of hosts would close that.

### Final status
- `node scripts/gen-convex-api.mjs`: OK (32 modules).
- `npx tsc --noEmit`: 0 errors in `convex/`, `lib/`, `tests/` and `app/api/`. The remaining 77 errors are all in `app/` and `components/` call sites that still use renamed backend functions; the frontend phase fixes those:
  - `app/contact/contact-form.tsx`
  - `app/dashboard/admin/{page,listings,reports,users}`
  - `app/dashboard/landlord/{page,analytics,billing,requests,listings,listings/new,listings/[id]/edit,listings/[id]/availability}`
  - `app/dashboard/messages/page.tsx`
  - `app/dashboard/profile/page.tsx`
  - `app/dashboard/tenant/{page,saved,searches}`
  - `app/housing-request/page.tsx`
  - `app/landlords/[id]/page.tsx`
  - `app/listings/[id]/page.tsx`
  - `app/onboarding/page.tsx`
  - `app/referral/page.tsx`
  - `app/search/page.tsx`
  - `components/{checkout-button,contact-modal,dashboard/mobile-nav,phone-verify-dialog,photo-upload,review-form,save-search-button}.tsx`
  - Notably, `components/photo-upload.tsx` calls `useMutation(api.files.getUrl)`; it must become `useQuery` or `convex.query` with a storage ID.
- `npx vitest run`: 5 files, 60/60 passing. That includes 7 new regression tests in a "review regressions" block in `tests/convex/core.test.ts`.

### Corrected public API summary
Only the deltas from the implementer's reference are listed; everything else stands as reported.
- **`files.deleteFile {storageId}`** → `{deleted, detached}`.
  - Admin: deletes the stored file (audited).
  - Others: detach only. It throws if the file isn't attached to their profile or listings, or if detaching would leave a listing with no photos.
- **Listing coordinates:** cards and `listings.getById` return coarsened `lat`/`lng` (2 decimals). `getById` returns exact `lat`/`lng` together with `address` and `checkInInstructions` when `viewer.canSeeAddress` is true.
- **`listings.update`:** non-admin changes to title, description, photos, address, city, state or ZIP on an active or inactive listing send it back to `pending`. System tags are re-derived from the current amenities.
- **`listings.deleteListing`:** throws if any booking is requested, offered, accepted, confirmed or active.
- **`availability.getByListing`:** returns every block still running, including long booked stays, plus up to 200 upcoming blocks, ordered by start.
- **`housingRequests.create`:** at most 5 open requests per user, counted across all of the user's rows.
- **Internal `payments.applyCheckoutCompleted`:** stores the webhook `amountCents` and `currency`, stacks featured time, and skips the boost if the listing was deleted. **`payments.upsertSubscription`** now updates `plan` and `creemProductId`.
- **`POST /api/realtime/token`:**
  - `conversation:<id>`: subscribe + presence.
  - `conversation:<id>:typing`: subscribe + publish.

Files changed in this pass:
- `/home/user/furnishsearcher/convex/listings.ts`
- `/home/user/furnishsearcher/convex/files.ts`
- `/home/user/furnishsearcher/convex/availability.ts`
- `/home/user/furnishsearcher/convex/housingRequests.ts`
- `/home/user/furnishsearcher/convex/payments.ts`
- `/home/user/furnishsearcher/app/api/realtime/token/route.ts`
- `/home/user/furnishsearcher/tests/convex/core.test.ts`
- `/home/user/furnishsearcher/convex/_generated/api.d.ts` (regenerated)

---

# Bookings/admin (review fixes)

## Adversarial review of backend engineer 2's modules

**Final status**
- `node scripts/gen-convex-api.mjs`: regenerated `api.d.ts` with 32 modules.
- `npx tsc --noEmit`: no errors in `convex/`, `convex/lib/`, `tests/` or `app/api/realtime`. All 77 remaining errors are in `app/` and `components/` (list at the end).
- `npx vitest run`: 5 files, 62/62 tests pass. That includes 3 new regression tests of mine, and the updated waitlist test.
- Nothing committed. Schema untouched.

### Issues found and fixed

1. **`convex/messages.ts` (markRead, ~L149): unread messages could be starved.**
   - **Bug:** it read `by_conversation_read` (read=false) with `take(200)` and only then filtered by `receiverId`. If the caller had 200+ unread outgoing messages, their own incoming messages were never marked read, so the badge stayed stuck.
   - **Fix:** the receiver filter now runs inside the query, before `take`.
   - **Test:** "markRead is not starved…". 250 outgoing plus 1 incoming: the old code marks 0; the new code marks 1.
2. **`convex/lib/conversations.ts` (postMessage, ~L120): wrong unread flags for non-participant senders.**
   - **Bug:** when the sender isn't in the conversation (an admin cancel's system message), `landlordRead` was set to true, so the host never saw it as unread.
   - **Fix:** `tenantRead = sender is tenant` and `landlordRead = sender is landlord`, so a non-participant sender leaves both sides unread.
3. **`convex/bookings.ts` (accept): two state-machine gaps.**
   - Accept no longer works on a request whose check-in date has passed. Before, the host could accept and the guest then couldn't confirm.
   - Accept is refused unless the listing exists and is active.
4. **`convex/bookings.ts` (confirm): listing status not checked.**
   - **Bug:** confirm didn't check the listing. A guest could confirm against a listing an admin had deactivated (the "deactivate_listing" report action) or one that had been deleted. That wrote a booked block and revealed the address and check-in instructions. The `listing!` usage was also removed.
   - **Fix:** confirm now requires the listing to exist and be active.
   - **Test:** "confirm and accept are refused once the listing is no longer active".
5. **`convex/bookings.ts` (bookedRanges): data exposed for inactive listings.**
   - **Bug:** this public query returned calendar ranges for any listing id, including inactive, pending or rejected ones. That didn't match `availability.getByListing`.
   - **Fix:** it now returns `[]` unless the listing is active or the caller is the owner or an admin. Covered by the same test.
6. **`convex/waitlist.ts`: OCC hot spot plus a heavy read on every join.**
   - **Bug:** `joinInternal` read up to 5,000 rows of the `by_created` range inside the insert mutation. Every concurrent join therefore conflicted with every other one.
   - **Fix:** `joinInternal` now does validation, rate limits, the dedupe point read and the insert. It returns `{alreadyJoined, email, createdAt}`.
   - The new `internal.waitlist.positionOf {createdAt}` (an internalQuery) computes position and total. The `join` action calls it after the mutation.
   - The public `join` return shape is unchanged. The test was updated to use the action and `positionOf`.
7. **`convex/admin.ts` (overview): could exceed the per-query read limits.**
   - **Bug:** it read about 15.5k docs in one query: 4×(500+500) listing docs, 10×500 bookings, 2,000 signups and so on. That is close to the 16k-doc limit and likely over 8 MiB with listing docs.
   - **Fix:** `COUNT_CAP` is now 200 and `SERIES_CAP` 1000. The listing series is capped at 100 per status, with a proper `seriesCapped` flag.
   - `newInbound.capped` was wrong: it compared the summed count of 4 kinds against the cap. It is now true only when any single kind hits the cap.
8. **`convex/admin.ts` (resolveReport): dismissed reports could carry enforcement.**
   - **Bug:** `dismiss: true` combined with `action: suspend_user`, `deactivate_listing` or `hide_review` applied the enforcement and still recorded the report as "dismissed".
   - **Fix:** that combination is now rejected. Covered by an assertion in the admin test.
9. **`convex/admin.ts` (listBookings): meaningless ordering.** It paginated by `by_status_expires`, which orders by `expiresAt`; that is undefined for most statuses. It now uses `by_status_checkin`, newest check-in first.
10. **`convex/media.ts` (deleteVideo and checkVideoOwner): orphaned Mux assets.**
    - **Bug:** deleting a video that was still `waiting_upload` left the Mux direct-upload URL live. A late upload would then create an orphaned, billable asset.
    - **Fix:** `checkVideoOwner` now also returns `muxUploadId` and `status`. `deleteVideo` calls `PUT /video/v1/uploads/{id}/cancel` in that case, best-effort, and only when Mux is configured.

### Verified OK (no change needed)
- **References:** every `internal.*` reference in `convex/` and `app/api/realtime` resolves to an exported function. That includes `internal.listings.expireFeatured` and all `internal.payments.*`.
- **No fetch in mutations:** Turnstile, Mux, Ably and Resend run only in actions.
- **Unset env vars are handled:** each integration degrades instead of throwing.
  - realtime is a no-op; mailer is a no-op; Turnstile passes.
  - Mux actions return `{enabled:false}`.
  - the Mux and Creem webhooks return 503; the token route returns 503.
- **Authz:** participant and owner checks hold on bookings, messages, reviews, quickReplies, notifications and media. Every admin function calls `requireAdmin`.
- **PII:** public projections use `publicUser` and `listingCard`. The guest gets the address and check-in instructions only in confirmed, active or completed. The token route returns 403 for suspended or unknown users.

### Remaining concerns (not fixed)
- **Ably publish capability.** Clients get `publish` on `conversation:<id>`, the same channel the server uses for `message` events. ADR-005 says publish is for typing only. A participant can therefore publish spoofed `message` events to the other party. The impact is low, because clients should refetch from Convex and server events carry no `clientId`. Two possible fixes: put typing on a separate channel (`conversation:<id>:typing`) with publish and make the main channel subscribe/presence only, or have clients ignore `message` events that carry a `clientId`. This needs a frontend decision.
- **Waitlist email enumeration.** `waitlist.join` returns `alreadyJoined` and the position for an existing email, which reveals whether an email is on the list. Anyone can also trigger a confirmation email to any address, limited to 5/h per email.
- **Hot single docs and ranges still cause contention.**
  - Rate-limit counters: `waitlist:global` and `inbound:global`.
  - Newsletter dedupe reads the 500 newest "new" newsletter rows, because the `inbound` table has no email index. A `by_email` index would need a schema change.
- **Orphaned Mux asset race.** An asset can be created after its video row is deleted: `applyAssetCreated` returns `matched:false` and nothing deletes the asset.
- **Review publishing lookback.** It is still 3 days (the cron scans by `checkOut`). It is also sensitive to `completeStays` backlog, which runs 100 rows per hour.
- **Short pages.** These can still come back short: `messages.list` (archived rows use up the 50-row window before filtering), `reviews.byListing` and `byHost` (filter then paginate), and `admin.listUsers` substring search.
- **Suspended users can still read.** Their queries (inbox, notifications, trips) still return data; only mutations are blocked by `requireUser`.
- **Creem (billing scope, unchanged).** A non-atomic idempotency check, `pickSubStatus` defaulting to active, and `metadata.userId` cast to `Id` without `normalizeId`. A bad id throws, the handler returns 500, and Creem keeps retrying.

### tsc errors left for the frontend phase (all in app/ and components/)
- **messages:** `getConversations` and `sendMessage` no longer exist, and `getMessages` now takes `conversationId: Id<"conversations">` plus `paginationOpts`. Affected:
  - `app/dashboard/messages/page.tsx`
  - `app/dashboard/landlord/page.tsx`
  - `app/dashboard/tenant/page.tsx`
  - `components/contact-modal.tsx`
  - `components/dashboard/mobile-nav.tsx`
- **reviews:** `canReview` now returns `{bookingId}`, and `create` takes `bookingId` (no `listingId`). Affected: `components/review-form.tsx`.
- **Not from my modules** (`listings.getAll`, `users.getAll`, `api.emails`, the analytics fields, the availability block shape, `publicUser` fields):
  - `app/contact/contact-form.tsx`
  - `app/onboarding/page.tsx`
  - `app/dashboard/admin/*`
  - `app/dashboard/landlord/{analytics,billing,listings,requests}`
  - `app/dashboard/profile`
  - `app/dashboard/tenant/{saved,searches}`
  - `app/housing-request`
  - `app/landlords/[id]`
  - `app/listings/[id]`
  - `app/referral`
  - `app/search`
  - `components/{checkout-button,phone-verify-dialog,photo-upload,save-search-button}.tsx`
- **Total:** 77 errors.

### Corrected public API summary (only what changed from the engineer's report)
- **bookings.accept:** also fails if check-in has passed or the listing is not active.
- **bookings.confirm:** also fails if the listing is missing or not active.
- **bookings.bookedRanges `{listingId}`:** `[]` for non-active listings unless the caller is the owner or an admin.
- **messages.markRead `{conversationId}` → `{marked}`:** marks only the caller's incoming messages, up to 200 per call.
- **waitlist.join:** return shape unchanged, `{position, total, alreadyJoined}`.
  - `internal.waitlist.joinInternal` now returns `{alreadyJoined, email, createdAt}`.
  - New: `internal.waitlist.positionOf {createdAt}` → `{position, total}`.
- **admin.overview:** counts are capped at 200, the signup series at 1000, and the listing series at 100 per status. `seriesCapped` and `newInbound.capped` are now accurate.
- **admin.resolveReport:** `dismiss: true` requires `action` to be `none` or omitted.
- **admin.listBookings `{status, paginationOpts}`:** ordered by check-in, newest first.
- **media.deleteVideo:** also cancels a pending Mux direct upload.
- Everything else matches the engineer's report.

### Files changed
In /home/user/furnishsearcher:
- `convex/bookings.ts`
- `convex/messages.ts`
- `convex/lib/conversations.ts`
- `convex/admin.ts`
- `convex/waitlist.ts`
- `convex/media.ts`
- `convex/_generated/api.d.ts` (regenerated)
- `tests/convex/bookings.test.ts`
- `tests/convex/admin.test.ts`
