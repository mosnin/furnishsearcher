# 08 Delivery report

Branch `claude/kind-bell-7si9ym`. Globe's premium UI is the base. Sign-in moved from Clerk to Better Auth on Convex. Each area's features were ported into Globe's look.

Verification:
- Gates: `tsc` clean, 86 test files / 879 tests passing, `next build` with 82 static pages.
- Visual checklist: `07-visual-checklist.md`.
- Some items depend on operator access to real services. They are listed as pending below, not as done.

## What shipped, by area

**Sign-in (Phase 1)**
- Email-code sign-in and sign-up, with an optional password.
- Account security page (`/account/security`): change email, set a password, see and end sessions, delete the account by emailed link.
- Google sign-in appears once its keys are set (D3). Turnstile appears once its keys are set.
- Existing Clerk users are linked by verified email on their first sign-in (operator runbook M0-M3).
- Suspended or removed accounts cannot open new sessions.

**Discovery and search (A)**
- One search pill that reads plain intent ("2 bed near the hospital, pets"). Chips can be edited.
- Listing tags and full-text search.
- On mobile, a list/map toggle. The map control no longer overlaps the zoom control.
- Guided search: styled price slider, custom controls, footer.
- AI reading of a request, for signed-in users only (D8).

**Booking lifecycle (B)**
- Stay requests and host special offers. Requests expire.
- Arrival details are revealed to confirmed travelers.
- Each listing has a stay and cancellation policy.
- Host calendar across every rental: confirmed stays, blocks, imported reservations, open requests.
- iCal export and import.
- Traveler "Your stays" page.

**Messaging (C)**
- Inbox and threads on dashboard primitives.
- Stay events show inline in the conversation.
- Typing and presence through Ably, when the key is set.
- Send limits, message notifications, email replies.

**Notifications and shell (D)**
- Notification bell with unread count.
- Notifications page with mark-all-read.
- Settings page for in-app, message-email and lead-email preferences.
- Error boundary with retry.
- Component library hidden from non-admins in production.

**Admin and trust (E)**
- Overview, accounts, listings and reports.
- Account suspension with session revocation.
- Audit log of staff actions.
- Waitlist console with invite and CSV export.
- Stay-request console.
- Abuse limits.

**Public content and legal (F)**
- Legacy pages moved onto Globe's public system:
  - contact, guides, housing request, referral, market insights, billing, 404, accessibility, privacy, cookies, terms.
- Competitor addresses and unbacked claims removed (D5, D6).
- `/waitlist` page.
- Five new legal pages as unlinked drafts (D9).
- Security headers, AVIF/WebP images.
- Contact and partnership forms go through a Turnstile-checked action.

**Listing detail, profiles, SEO and agent API (F2)**
- Listing page metadata and JSON-LD.
- Public landlord and traveler profiles.
- Video tour and cancellation policy on the listing.
- Sitemap of published pages.
- `/api/v1` agent API with rate limits.

**Host listings and video (G)**
- Listing editor cleanup: one field style, sentence case, stay policy and search tags.
- Mux video upload and playback.
- A new or changed video sends the listing back to review (D7).
- Hosts are emailed on approval. Deleting a listing purges its video.

**Account, onboarding and traveler dashboards (I)**
- Onboarding in Instrument Sans.
- Account, wishlist and profile pages without navy or lucide.
- Traveler dashboard: saved rentals and saved searches.

**Design system (V)**
- Focus ring.
- Slider styles.
- Motion tokens and micro-interaction primitives: press scale, chip pop, number pop, reveal, skeleton.
- All of it switches off under reduced motion.

**QA harness**
- `/qa/<screen>`: 94 screens that render real pages over recorded fixtures.
- Development only, and only with `QA_FIXTURES=1` (`docs/qa-fixtures.md`).

## Environment variables

This merges the `docs/auth.md` table with every `process.env` read in `app/`, `lib/`, `convex/` and `components/`.
- "Convex" means `npx convex env set` on the deployment.
- "Next" means the Vercel project.
- Values are never committed. `.env.example` lists the Next-side names.

| Where | Variable | Required | Purpose |
|---|---|---|---|
| Convex | `BETTER_AUTH_SECRET` | yes | Auth signing and encryption secret (`openssl rand -base64 32`). |
| Convex | `SITE_URL` | yes | Public origin of the Next app; Better Auth `baseURL` and only trusted origin. |
| Convex | `CONVEX_SITE_URL`, `CONVEX_CLOUD_URL` | built in | Set by Convex. Do not set. |
| Convex | `JWKS` | optional | Static JWKS from `auth:rotateKeys`. |
| Convex | `AUTH_EMAIL_MODE`, `AUTH_CONTACT_MODE` | yes | `test` or `prod`. `CLERK_EMAIL_MODE` / `CLERK_CONTACT_MODE` are still read as a fallback for one release. |
| Convex | `RESEND_API_KEY` | production | Sign-in codes, verification, deletion links and every product email. |
| Convex | `EMAIL_FROM` | production | Sender for product email. |
| Convex | `AUTH_EMAIL_FROM` | optional | Sender for auth email. Falls back to `EMAIL_FROM`. |
| Convex | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional | Enable Google sign-in (D3). |
| Convex | `TURNSTILE_SECRET_KEY` | optional | Enables the captcha check on sign-up, code requests and public forms. |
| Convex | `AUTH_DEV_CODE_CAPTURE` | local only | `1` stores codes in `devAuthCodes`. Refused unless the backend is local and Resend is off. |
| Convex | `AUTH_LEGACY_LINKING` | migration | `off` at M3 stops legacy linking. |
| Convex and Next | `AUTH_PROXY_SECRET` | production | Same random value on both. Trusts the client IP from `/api/auth` and keys the `/api/v1` rate limit. |
| Convex and Next | `APP_URL` | yes | Public app origin for billing redirects and email links. |
| Convex and Next | `NEXT_PUBLIC_APP_URL` | yes | Public app origin, used in links, emails and referral URLs. |
| Convex and Next | `ABLY_API_KEY` | optional | Realtime typing, presence and thread events. Next issues tokens from `/api/realtime/token`, and Convex publishes. Without it, messaging works without live presence. |
| Convex | `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET` | optional | Listing video. The webhook URL is `<NEXT_PUBLIC_CONVEX_SITE_URL>/mux/webhook`. Without them, video uploads are switched off. |
| Convex | `AI_SEARCH_ENABLED` | optional | `1` turns on AI reading in guided search through the Convex AI gateway. Signed-in only (D8). |
| Convex | `SUPPORT_EMAIL` | optional | Staff inbox for support-case notifications. |
| Convex | `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET`, `CREEM_PRODUCT_LANDLORD_PRO`, `CREEM_PRODUCT_LANDLORD_PREMIUM`, `CREEM_PRODUCT_TENANT_PLUS`, `CREEM_PRODUCT_FEATURE_LISTING` | for billing | Creem checkout and webhooks. |
| Convex | `JUMIO_REGION`, `JUMIO_MODE`, `JUMIO_CLIENT_ID`, `JUMIO_CLIENT_SECRET`, `JUMIO_WORKFLOW_KEY` | for identity checks | Hosted ID and selfie verification. |
| Convex | `GEOAPIFY_API_KEY` | optional | Place and neighborhood lookup. US street addresses work without it. |
| Convex | `MESSAGE_REPLY_DOMAIN`, `MESSAGE_REPLY_KEY`, `RESEND_RECEIVING_WEBHOOK_SECRET` | optional | Reply-by-email for message notifications. |
| Convex | `RENTAL_DOCUMENT_ACTIVE_KEY`, `RENTAL_DOCUMENT_KEYRING` | for documents | Encryption keys for the stay document workspace. |
| Convex | `ROCKET_API_MODE`, `ROCKET_CLIENT_ID`, `ROCKET_CLIENT_SECRET`, `ROCKET_SIGN_UI_URL` | optional | Lease e-signature provider. |
| Convex | `STEADILY_ENABLED`, `STEADILY_API_KEY` | optional | Landlord insurance provider. |
| Next | `NEXT_PUBLIC_CONVEX_URL` | yes | Convex deployment URL. |
| Next | `NEXT_PUBLIC_CONVEX_SITE_URL` | yes for custom domains | Where `/api/auth/*` is forwarded. Derived from a `.convex.cloud` URL when unset. |
| Next | `NEXT_PUBLIC_SITE_URL` | recommended | Canonical origin for SEO, the sitemap and the agent API. |
| Next | `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED` | optional | `1` shows the Google button. Set it only with the Convex Google keys. |
| Next | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | optional | Shows the Turnstile widget. Pair it with `TURNSTILE_SECRET_KEY`. |
| Next | `NEXT_PUBLIC_SUPPORT_EMAIL` | recommended | Support address on legal and support pages. When unset, links go to `/contact` (D5). |
| Next | `NEXT_PUBLIC_PRIVACY_EMAIL` | recommended | Privacy address on the privacy and cookies pages. Falls back to the support address (D5). |
| Next | `AUTH_CLIENT_IP_HEADER` | other hosts | Visitor-IP header. Default `x-real-ip` (Vercel). |
| Next | `CONVEX_DEPLOY_KEY` | build | Used by `npx convex deploy` in the Vercel build. |
| Next (dev) | `QA_FIXTURES` | dev only | `1` serves `/qa/<screen>`. Ignored whenever `NODE_ENV=production`. |
| Next (local) | `LOCAL_PREVIEW_ORIGIN`, `LOCAL_PREVIEW_ACCOUNT_FILE` | local only | Set by `npm run dev:preview` (`docs/local-preview.md`). |
| Remove | `NEXT_PUBLIC_CLERK_*`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`, `CLERK_CONTACT_WEBHOOK_*` | | No longer read. |

## Dashboard setup

**Convex**
1. Create or choose the production deployment. Copy its `.convex.cloud` and `.convex.site` URLs.
2. Settings → Environment Variables:
   - Set every Convex row above that applies.
   - The minimum is `BETTER_AUTH_SECRET`, `SITE_URL`, `AUTH_EMAIL_MODE=prod`, `AUTH_CONTACT_MODE=prod`, `RESEND_API_KEY`, `EMAIL_FROM`, `AUTH_PROXY_SECRET` and `APP_URL`.
3. Settings → Deploy keys: create a production deploy key for Vercel.
4. After the first deploy:
   - Run `npx convex run auth:rotateKeys` if you want a static `JWKS`.
   - Run the search backfills once: `npx convex run listings:backfillSearchText` and `npx convex run users:backfillSearchText`. Each reschedules itself page by page and is safe to run again; once finished it does nothing. Until each finishes, listing word search and the admin account name search use their slower fallback.
   - Run the deletion-marker backfill: `npx convex run authMigration:backfillOffboarded '{"cursor":null}'` (docs/auth.md, runbook).
   - Run the operator runbook below.
5. Point the Mux webhook at `https://<deployment>.convex.site/mux/webhook`. Point the Creem webhook at `https://<deployment>.convex.site/webhooks/creem`.

**Vercel**
1. Import the repository. Framework: Next.js.
2. Build command: `npx convex deploy --cmd 'npm run build'`, so Convex functions deploy with each build (`package.json` `build` is plain `next build`). Set `CONVEX_DEPLOY_KEY` in Production.
3. Environment Variables (Production and Preview): every "Next" and "Convex and Next" row above.
   - `AUTH_PROXY_SECRET` must match Convex.
   - Leave `QA_FIXTURES` unset.
4. Domains: add the production domain. Set `SITE_URL`, `APP_URL`, `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_SITE_URL` to it.
5. Google Cloud console: add `https://<domain>/api/auth/callback/google` as an authorized redirect URI before you set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=1`.
6. Resend: verify the sending domain used in `EMAIL_FROM`.

## Operator runbook

See `docs/auth.md`, sections "Operator runbook (02 section 6)" (M0 count, M1 Clerk import, M2 link reviews, M3 freeze, suspension) and "Not verified in this sandbox".

## Client decisions (defaults applied)

| # | Decision | Applied default |
|---|---|---|
| D1 | Real Clerk users in production? | Path L code shipped. The operator runs the M0 count to choose Path S or L. |
| D2 | SMS provider and legacy phone proofs | Phone plugin off. Legacy proofs are honored until they expire (Option B). New hosts cannot show a phone number until an SMS vendor is added. |
| D3 | Google sign-in | Off until `GOOGLE_CLIENT_ID/SECRET` and `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=1` are set. |
| D4 | Session revocation | 15-minute JWT window plus block flags checked on every call. Role changes, linking and contact proofs also need a live session. |
| D5 | Legal entity, mailboxes, processors | `furnishfinder.com` replaced with `NEXT_PUBLIC_SUPPORT_EMAIL` / `NEXT_PUBLIC_PRIVACY_EMAIL`, falling back to `/contact`. Unverifiable processors removed. The entity name is left for counsel. |
| D6 | Referral reward | No reward. The copy says referrals carry no rewards or credits. |
| D7 | Video change needs re-approval | Yes. A new or changed video sets the listing back to review. |
| D8 | Anonymous AI search | Signed-in only. |
| D9 | Five new legal pages | Shipped as drafts. They are not linked from the footer, `/legal` or the sitemap until counsel approves. |

## Operator-only items (pending, not done)

- **P-OP1 auth smoke** on a real deployment: sign up by code, sign in, link one legacy account, delete an account, suspend and revoke.
- **M0 user count and M1 Clerk user export:** they must run while the Clerk instance still answers.
- **Resend domain verification** for `EMAIL_FROM`. Without it, nobody can sign in.
- **Google redirect URI** in the Google Cloud console.
- **SMS vendor choice** (D2), then a phone-number plugin.
- **Keys:** Ably, Mux (with the webhook) and Turnstile (site and secret key).
- **Counsel review** of the five legal drafts, the terms additions and the entity name (D5, D9).
- **Seeded-backend screenshot run.**
  - This phase checked data screens against recorded fixtures only.
  - Re-run `scripts/qa/shot.cjs` against a seeded deployment.
  - Also check host-IP forwarding (`x-real-ip`) once on the real host.

## Known limitations

- **No live services from this sandbox.** Better Auth over HTTP, Resend, Google OAuth, Turnstile, Ably, Mux, OSM tiles and Convex cloud were never exercised end to end.
  - Auth was verified with convex-test, typecheck, build and static screenshots only.
  - The real JWT claim mapping is unverified until P-OP1.
- **Phone display.** No SMS provider is configured. Hosts without a legacy phone proof cannot show a phone number.
- **Revoked sessions.** A revoked session keeps read access for up to 15 minutes (D4).
- **Generated API types.** `convex/_generated/api.d.ts` was edited by hand to list the new modules. The first real `npx convex dev` must regenerate it and the result must be diffed.
- **Hosted QA scripts.** `scripts/hosted-*.mjs` and the public smoke scripts still create Clerk users. They need porting once a test mailbox or code capture is chosen.
- **QA harness fixtures.** Most screens have no fixture for `notifications:unreadCount`, so the bell stays in its loading state there.
- **Copy and polish (L) still open:**
  - The methodology notes on owner analytics are still technical (UTC days, collection windows).
  - "UTC" wording in the privacy policy.
  - The legal documents still say "host".
  - A blue "List your property" link on the home dark section.
  - Native selects on the lead-email settings.
  - The search Dates/Months and list/map toggles lost their ink ring when `.w-segmented` was aligned with the waitlist.
- **Hosted QA smokes.** 31 `scripts/local-*` smokes still call the removed `users:getByClerkId`, and `scripts/qa/shot.cjs` still sets leftover Clerk cookies.
- **Paginated search across a backfill flip.** When `searchTextV1` or `userSearchTextV1` completes while someone is paging, the next page starts the new index from its first page, so rows already shown can repeat once.
- **Dashboard typeface.** The dashboard keeps the system font at 13px while public pages use Instrument Sans. This is deliberate (01 rule 1, 00-plan C8).
