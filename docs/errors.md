# Errors shown to people

Convex production deployments replace the message of a plain `Error` thrown from a query, mutation or action with "Server Error" (04-backend-audit H1). A `ConvexError` keeps its data. Globe therefore splits errors in two.

**Messages for people.**
- On the server, throw `userError("…")` from `convex/lib/errors.ts`. It returns a `ConvexError` whose data is the message string, so `error.message` on the server and in convex-test is the same text as before.
- Shared validation in `lib/` that also runs inside Convex functions (`lib/search.ts`, `lib/stays.ts`, `lib/housing.ts` and others) throws `userError` too. On the client a `ConvexError` is still an `Error`, so local form checks behave as before.
- A custom error class whose messages people should read extends `ConvexError<string>`, not `Error` (`CalendarImportError` in `lib/calendar/errors.ts`). `calendarFeeds.link` throws it straight to the browser.
- An HTTP action that answers with JSON instead of rethrowing reads a caught error with `userErrorText(error, fallback)` from `convex/lib/errors.ts`. It returns the `userError` data, also for one raised inside `ctx.runMutation` (where `message` carries runtime framing), and the fallback for anything else.
- A user error never interpolates a document id. Say "Listing not found", not "Listing k57… not found".
- In the UI, read a caught error with `errorMessage(error, fallback)` from `lib/errors.ts`. It returns the `ConvexError` data, the message of a plain client-side `Error`, or the fallback for any other error that came back from Convex. A development "[CONVEX M(…)] [Request ID: …]" string or a production "Server Error" is never shown.

**Internal invariants.** These stay plain `Error`. A person sees the caller's fallback text, which is intended. Each one is one of the following:
- broken stored state;
- a provider or webhook protocol failure;
- missing server configuration;
- a sentinel code caught inside the same module;
- a guard against calling a function the app no longer uses;
- a malformed client-generated reference;
- a programming error in the arguments of a shared helper (`rateLimit`, `audit`, `notify`).

`tests/errors.test.ts` reads the list below and fails when a `throw new Error(` in `convex/**` (or in a shared `lib/` file that Convex imports, directly or through other `lib/` files) is not on it. It also fails on any throw of a custom class that extends plain `Error` in those files, and on a user error that interpolates an id. A new internal invariant must be added here; anything a person should read must use `userError`.

## Internal invariants (plain `Error`)

Whole files (every throw is internal):
- `convex/billingWebhook.ts` (signed Creem webhook processing: envelope, identity and status consistency)
- `convex/demoMigration.ts` (development demo seed)
- `convex/previewSeed.ts` (internal setup only, requires an empty preview and three distinct account IDs)
- `convex/authDevCodes.ts` (local-only sign-in code capture)
- `lib/email-webhook.ts` (sentinel codes `too_large`, `missing_body`, caught by the inbound email route)
- `lib/received-email.ts` (sentinel `invalid_mailbox`, caught by the caller)

Single messages:
- `convex/analytics.ts`: "Use the paginated listing-performance report for this account."
- `convex/bookingEmails.ts`: "Invalid app URL"
- `convex/reviewEmails.ts`: "Invalid app URL"
- `convex/reviewInvitationEmails.ts`: "Invalid app URL"
- `convex/inboundEmailActions.ts`: "unconfigured"
- `convex/inboundEmailActions.ts`: "provider_unavailable"
- `convex/guidedSearch.ts`: "provider_failed"
- `convex/guidedSearch.ts`: "invalid_output"
- `convex/inboundEmails.ts`: "Invalid provider email reference"
- `convex/lib/inbox.ts`: "Inbox totals need reconciliation."
- `convex/lib/responsiveness.ts`: "Response statistics need reconciliation."
- `convex/lib/reviews.ts`: "Review totals need staff reconciliation."
- `convex/lib/listingIds.ts`: "Property ID allocation needs review."
- `convex/rentalDocs.ts`: "Invalid stored document metadata."
- `convex/rentalDocs.ts`: "Private encrypted storage metadata is invalid."
- `convex/lib/rocket.ts`: "Invalid Rocket Lawyer signing-page configuration."
- `convex/lib/rocket.ts`: "Invalid Rocket Lawyer record reference."
- `convex/lib/rocket.ts`: "Invalid Rocket Lawyer API route."
- `convex/lib/rocket.ts`: "Rocket Lawyer request failed ("
- `convex/rocketSign.ts`: "Unexpected provider binder location."
- `convex/identity.ts`: "Invalid identity authentication response."
- `convex/geo.ts`: "Location service returned no data."
- `convex/geo.ts`: "Location response exceeded its limit."
- `convex/marketInsights.ts`: "Invalid market category"
- `convex/marketInsights.ts`: "Invalid observation reference"
- `convex/listingPerformance.ts`: "Invalid listing observation."
- `convex/payments.ts`: "Checkouts must be created through the authenticated billing action."
- `convex/payments.ts`: "Use the atomic signed webhook processor for billing state changes."
- `convex/payments.ts`: "Provider checkout changed for the same request."
- `convex/files.ts`: "Use the authenticated photo upload endpoint."
- `convex/profileImages.ts`: "This storage object already belongs to another upload."
- `convex/listings.ts`: "Large portfolios must use the paged owner directory or public owner listings."
- `convex/lib/rateLimit.ts`: "rateLimit needs a key"
- `convex/lib/audit.ts`: "audit needs an action"
- `convex/lib/notify.ts`: "notify needs a kind"
- `lib/billing.ts`: "Billing provider returned an invalid link."
- `lib/billing.ts`: "Billing return address is not configured."
- `lib/billing.ts`: "Invalid billing return address."
- `lib/billing.ts`: "Billing requires a secure return address."
- `lib/listing-performance.ts`: "Invalid reported UTC window."
- `lib/identity.ts`: "Invalid identity verification link."
- `lib/identity.ts`: "Identity result does not match this verification attempt."
- `lib/photos.ts`: "Configure NEXT_PUBLIC_CONVEX_SITE_URL for photo uploads."
- `lib/guided-search.ts`: "Invalid " (AI output parsing: interpretation, duration, unit and flexibility checks)

## Counts at Phase 1B

- The codemod moved 533 throws in `convex/**` and 54 in shared `lib/` files to `userError`. 61 in `convex/**` and 23 in `lib/` stayed internal; the three helper argument guards added in 1B make 64 in `convex/**`.
- 77 UI call sites moved from `e.message` to `errorMessage(e, fallback)`: 74 `x instanceof Error ? x.message : "…"` sites, both error boundaries (`app/error.tsx`, `app/dashboard/error.tsx`) and `components/message-email-settings.tsx`. The audit's figure of 88 came from a wider grep that also matched non-error `.message` fields.

## Phase 1B review fixes

- `CalendarImportError` extended plain `Error`, and `calendarFeeds.link` threw it for a bad export link, so owners would have read "Server Error" in production. It is now a `ConvexError`. The gate did not see it because it matched only `throw new Error(` and only `lib/` files imported directly from `convex/`.
- Nine user errors interpolated a document id (`Listing ${id} not found` and similar, in `listings.ts`, `saved.ts`, `users.ts`). They now read "Listing not found", "Landlord not found" and "User not found".
- The profile-image and photo upload HTTP actions forwarded `error.message` of any caught error, which would have sent internal invariant text (for example "This storage object already belongs to another upload.") to the browser. They now use `userErrorText`.
