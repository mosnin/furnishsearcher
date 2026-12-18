# Launch checklist

What must happen outside the codebase (or in deferred scope) before public launch. Ordered by blocking severity. Items marked **[code]** need engineering work; everything else is configuration, vendor setup or a business/legal decision.

## 0. Blocking decisions

| # | Decision | Why it blocks | Recommendation |
|---|---|---|---|
| 0.1 | **Brand name.** The working name "FurnishFinder" is one letter-cluster away from "Furnished Finder", the direct competitor whose feature set this product matches. | Trademark confusion risk (Lanham Act likelihood-of-confusion) on every page, email and legal document. | Choose a distinct name before any public traffic. The brand is centralized: set `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_LEGAL_ENTITY` (web) and `SITE_NAME` (Convex) and update the default in `lib/site.ts`. Run a USPTO TESS/clearance search. |
| 0.2 | **Booking payments model.** Creem (current billing provider) is a merchant of record for software subscriptions. It cannot collect rent from guests and pay out hosts. | Airbnb-parity booking (pay at confirmation, hold deposits, pay out hosts) needs a marketplace payments provider with KYC'd connected accounts. | Stripe Connect (Express accounts) or an equivalent. The booking state machine already has the attach point: the `accepted -> confirmed` transition in `convex/bookings.ts` (`confirm`). Until then the platform is "request + message + confirm dates", and money moves under the lease the parties sign. Terms and Host Terms are written for that model. |
| 0.3 | **Legal review.** Drafts are in place: `/terms`, `/privacy`, `/cookies`, `/host-terms`, `/community-guidelines`, `/nondiscrimination`, `/cancellation-policy`, `/copyright`, `/accessibility`. | Arbitration clause, state privacy disclosures, fair-housing language and the cancellation windows need counsel sign-off. | Fill `NEXT_PUBLIC_LEGAL_ENTITY`, `NEXT_PUBLIC_LEGAL_ADDRESS`, `NEXT_PUBLIC_GOVERNING_LAW`, the `NEXT_PUBLIC_*_EMAIL` addresses and `SITE.legalEffectiveDate` in `lib/site.ts`. Register a DMCA designated agent with the US Copyright Office (required for the 512(c) safe harbor). |

## 1. Core platform configuration

### Vercel preview environment
- The project's preview env vars (`NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_APP_URL`) are scoped to the `codex/furnished-finder-parity` branch only. Other branches build without a Clerk key and fail while prerendering. Widen them to all preview branches (or add them per branch).
- `next build` passes locally with keys present; it fails at prerender without `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, by design.
- Dev galleries at `/dev/gallery/*` (component fixtures for QA) return 404 in production unless `NEXT_PUBLIC_ENABLE_GALLERY=1`.

### Clerk (auth)
- Create production instance; set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`.
- Create a JWT template named **`convex`** (Clerk dashboard > JWT templates > Convex). Add the `email_verified` claim so admin bootstrap only trusts verified emails.
- Set `CLERK_JWT_ISSUER_DOMAIN` in the **Convex** dashboard to the template's issuer.
- Redirect URLs: after sign-in `/dashboard`, after sign-up `/onboarding`.

### Convex (database, functions, crons)
- `npx convex deploy` from CI with `CONVEX_DEPLOY_KEY`. This also regenerates `convex/_generated/api.d.ts` (the repo uses `scripts/gen-convex-api.mjs` offline).
- Convex env vars: `CLERK_JWT_ISSUER_DOMAIN`, `ADMIN_EMAILS` (comma-separated), `APP_URL`, `SITE_NAME`, `SUPPORT_EMAIL`, `EMAIL_FROM`, `RESEND_API_KEY`, `ABLY_API_KEY`, `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET`, `TURNSTILE_SECRET_KEY`, Creem vars (billing).
- After first deploy run the backfills once:
  - `npx convex run listings:backfillSearchText` (tags + search text for pre-existing listings)
  - the conversation-key backfill in `convex/messages.ts` (see its internal mutations)
- Verify crons in the dashboard: booking expiry (15 min), stay start/complete, review reveal, featured expiry.
- Enable daily backups / snapshot export; document restore.

### Email (Resend)
- Verify the sending domain: SPF, DKIM, DMARC (`p=quarantine` after a week of clean reports).
- `EMAIL_FROM` must be on the verified domain. Without `RESEND_API_KEY` emails are skipped and logged (by design).

## 2. Integrations (implemented, need credentials)

| Integration | Purpose | Env | Graceful fallback | To finish |
|---|---|---|---|---|
| **Ably** | Presence, typing indicators, instant message ping | `ABLY_API_KEY` (server only) | Convex reactive queries still deliver messages live; typing/presence hidden | Create app; key with `publish`, `subscribe`, `presence`, token-request capability. **[code]** Move client typing publishes to a separate `conversation:<id>:typing` channel and make the main channel subscribe/presence-only for clients (prevents spoofed server events). |
| **Mux** | Listing video tours | `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET` | Video step hidden | Webhook URL: `https://<convex-site-url>/mux/webhook`. Consider signed playback + per-listing limits. **[code]** Cleanup job for assets created after their video row was deleted. |
| **Cloudflare Turnstile** | Bot protection on waitlist, contact, newsletter, affiliate forms | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Widget hidden, server check passes | Create widget for the production hostname (managed / interaction-only). |
| **Cloudflare (edge)** | CDN, WAF, DDoS | DNS | n/a | Proxy the apex through Cloudflare; WAF managed rules; rate-limit rules on `/api/*`, `/sign-in`, `/sign-up`; cache rules for `/_next/static/*` and images. |
| **Cloudflare R2** | Optional media origin for photos | `R2_*` | Convex storage (current default) | **[code]** Not wired. Only needed if Convex storage egress becomes a cost issue; add presigned PUT + an `images.loader`. |
| **Creem** | Host subscriptions / featured boosts | `CREEM_*` | Billing UI says not available | Out of scope this pass. Known issues: non-atomic webhook idempotency, `pickSubStatus` defaults to active, plan changes not applied, `metadata.userId` not normalized. |

## 3. Product gaps to close before or soon after launch

**[code]** unless noted.

- **Geocoding.** Listings have optional `lat`/`lng` but nothing sets them. Add geocoding on create/update (Mapbox, Google, or Geoapify) and store exact coords (public responses already round to ~1 km).
- **Map tiles.** The map uses OpenStreetMap's public tile server, whose usage policy disallows heavy commercial traffic. Switch to a commercial tile provider (MapTiler, Stadia, Mapbox) before launch.
- **Identity verification.** Verification badges are admin-set only. Integrate Stripe Identity or Persona and set `identityVerified` from the webhook.
- **Phone verification.** UI exists but there is no SMS provider; badges cannot be self-set (by design). Use Clerk phone verification or Twilio Verify.
- **Background / credit screening** for hosts who require it (TransUnion SmartMove, Checkr) and **e-sign leases** (Dropbox Sign, DocuSign). FurnishedFinder-class hosts expect both.
- **Payments for bookings** (see 0.2).
- **Uploads table** to track uploader ownership and garbage-collect orphaned storage files.
- **Soft delete for listings** so conversations, reviews and payments never reference a missing listing.
- **Suspended users**: mutations are blocked and live listings are deactivated on suspension (both the admin action and report resolution). Reads are not yet limited.
- **Counters at scale**: admin KPIs and waitlist position use bounded scans. Move to the Convex aggregate component or counter documents past ~10k rows per table.
- **Search**: city casing is normalized on write (`canonicalCity`); run `listings:backfillSearchText` once to fix existing rows. Consider a vector index for semantic matching once inventory exists (the intent parser already isolates residual free text).
- **Notifications**: web push / mobile push (currently in-app + email).
- **Referral rewards**: codes are captured (`/referral/join`, `/sign-up?ref=`), but `referrals.markConverted` is never called and no reward exists. The waitlist share code is client-derived (SHA-256 of the email); issue it server-side instead.
- **Admin data gaps**: `admin.listUsers` name search filters each page after fetching (use a search index); no `admin.userDetail` (bookings, reports, non-active listings); no per-status report or per-kind inbound counts; waitlist tab counts read up to 5,000 rows.
- **Listing detail**: no "similar homes" query and no map on the page; no Open Graph image for listings or the site.
- **Analytics with consent**: cookie banner exists; add a privacy-friendly analytics tool only behind the "optional" choice.

## 4. Operations

- **Observability**: Sentry (Next.js + Convex), Convex log streams to a log store (Axiom, Better Stack, Datadog), uptime checks on `/` and the Convex `/health` HTTP route.
- **CI** (GitHub Actions): `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npx next build`, `npx convex deploy` on main. Add Dependabot and secret scanning.
- **Security**: security headers are set in `next.config.ts`; add a CSP once third-party script origins are final (Clerk, Turnstile, Mux, Ably). Pen test before taking payments.
- **Hosting**: Vercel works as-is. Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`) is supported if you want the whole edge on Cloudflare; validate Clerk middleware and image optimization there before switching.
- **Support**: monitor `/dashboard/admin/inbound`, `/dashboard/admin/reports`; define response SLAs; set up `SUPPORT_EMAIL`.
- **Admin bootstrap**: add founders' emails to `ADMIN_EMAILS`, sign in once, confirm the Admin nav appears, then review `/dashboard/admin/audit`.

## 5. Content

- Replace placeholder company details in `lib/site.ts`.
- Social links (none rendered until provided).
- Real host and guest stories (pages are honest "coming soon" states; fabricated testimonials, press and statistics were removed).
- Pricing: currently "free during early access". Update `/pricing` and Terms together when fees are introduced.
