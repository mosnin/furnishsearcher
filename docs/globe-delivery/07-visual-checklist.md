# 07 Visual checklist (Phase 4 verification)

This maps every H and M item in `05-visual-inspection.md` to a screenshot and a result. It also covers the new routes and the reduced-motion and keyboard passes.

## How the images were taken

- **Script:** `scripts/qa/shot.cjs` at 1440x900 (`desktop-*`) and 390x844 (`mobile-*`). Requests to other hosts are aborted.
- **Public routes:** a production build (`next build` then `next start`) with only `NEXT_PUBLIC_CONVEX_URL` set to a placeholder.
  - First run: `shots/final/public/`, 96 images.
  - Re-shoot after fixes: `shots/final/public-fix/`.
- **Data screens:** `QA_FIXTURES=1 next dev` at `/qa/<screen>`, which renders real pages over recorded fixtures (`docs/qa-fixtures.md`).
  - First run: `shots/final/qa/`, 70 images plus 19 `*-pane.png`.
  - Re-shoot after fixes: `shots/final/qa-fix/`.
- **Inner-scroll panes:** the dashboard main pane scrolls on its own. For `*-pane.png` the shell was expanded with CSS and the `.dashboard-main` element was captured, so the 900px cut-off from 05 no longer applies.
- **Where the images are:** all paths are relative to the verifier's scratchpad, `/tmp/claude-0/s/642927611377/scratchpad/shots/final/`. They are not committed. Run the same script again to reproduce them.
- **Review:** every image was opened and looked at.
- **Sign-in redirects:** in the production build, `/dashboard*`, `/account*` and `/onboarding` redirect to `/sign-in?redirect=…` because there is no session. For those routes the harness image is the evidence.

Result values:
- **PASS**
- **FAIL** (still open)
- **FIXED** (failed in the first run, fixed in this phase and re-shot)
- **KEPT**: Globe's own design, recorded in `01-design-language.md`. Left as is on purpose.
- **BLOCKED**: blocked by the sandbox, with the reason.

## 05 H and M items

### `/search`

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| "Search this map area" sits on the Leaflet zoom control | H | `public/desktop-search_city_Austin.png`, `public/mobile-search_city_Austin.png`, `qa/desktop-qa_a_search_austin.png` | PASS. Zoom is at the top right and the button has its own place. Map tiles are BLOCKED (OSM is unreachable), so the map is grey. |
| Blue-grey skeleton cards | M | `public/desktop-search.png` | PASS. Neutral `#f5f5f5`-family fill. |
| Filters pill shorter than the header pill; "Save search" floats | M | `public/desktop-search_city_Austin.png` | PASS |
| Mobile map stacked under every card | M | `public/mobile-search_city_Austin.png`, `qa/mobile-qa_a_search_austin.png` | PASS. A list/map toggle. |

### `/search/guided`

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| Price slider has no thumbs; min/max boxes 800px apart | H | `public/desktop-search_guided.png`, `qa/desktop-qa_a_guided_signed_in.png` | PASS. Track, range and two thumbs. The boxes sit side by side. |
| Duplicate "globe" wordmark above the H1 | M | same | PASS |
| Native checkbox, date and select controls mixed with custom ones | M | same | PASS. Custom chips, date fields and selects. The "Stay preferences" selects are about 30px against 40px inputs (L). |
| No footer | M | same | PASS |

### Listing, request, profile and account loading states

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| Bare loading text on `/listings/[id]/request` and `/travelers/[id]` | M | `public/desktop-listings_k17…_request.png`, `public/desktop-travelers_k17….png` | PASS. Skeletons. On mobile the request skeleton card is narrow (about 160px, L). |
| Request page with data (new check) | — | `qa-fix/mobile-qa_b_stay_request.png` (before: `qa/mobile-qa_b_stay_request.png`) | FIXED. On mobile the "Owner approval" and "Stay details" cards rendered above the H1 "Review your stay request". The cause was `column-reverse` combined with explicit `order` values in Globe's `property.css`. The column now reads heading, stay details, then policy. |

### `/cities`

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| Section at x=160 vs hero at x=152; mobile gutters 12 vs 16 | M | `public-fix/desktop-cities.png`, `public-fix/mobile-cities.png` | FIXED. Everything sits on x=152. The mobile search field is full width. |
| "All States" select has a different size and Title Case | M | same | FIXED. 40px pills for search, sort and state. "All states", "Sort", "By state". Neutral stars instead of amber. |

### `/list-your-property` and `/pricing`

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| `.public-workflow` steps unstyled | H | `public/desktop-list_your_property.png` | PASS |
| 4 cards in a 3-column grid; Title Case card titles | M | same | PASS. 2x2 grid, sentence case. |
| Pricing checkout slabs about 28px tall | M | `public/desktop-pricing.png` | PASS. Pill CTAs. |

### Company pages

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| Three "Back to Home" treatments | M | `public/desktop-about.png`, `desktop-careers.png`, `desktop-press.png`, `desktop-affiliates.png`, `desktop-success_stories.png` | PASS. No back links. |
| Header at x=272, cards at x=288 or x=384 | M | same | PASS. Aligned at x=152. |
| `/affiliates` Title Case labels; blue-grey band against the footer | M | `public/desktop-affiliates.png` | PASS |

### `/contact`

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| Three field styles in one form | M | `public/desktop-contact.png`, `public/mobile-contact.png` | PASS |
| Placeholder reads as prefilled | M | same | PASS |
| 28px "Send Message"; Title Case | M | same | PASS. 44px pill, "Send message". |

### Legal and content

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| `furnishfinder.com` addresses and URL | H | `public/desktop-accessibility.png`, `desktop-cookies.png`, `desktop-privacy.png`, `desktop-referral.png` | PASS. `grep -ri furnishfinder app components lib convex` finds 0 matches. With no env set, addresses fall back to `/contact`. |
| `/cookies` names Google Analytics, Mapbox and Stripe | H | `public/desktop-cookies.png` | PASS. Not named. |
| `/terms` §5 "list one property at no cost" vs paid publication; "globe, Inc." | H | `public/desktop-terms.png` | PASS for §5. The entity name is a counsel item under D5 and D9. |
| Blue links, navy rule, amber notes; response-time promises | M | `public/desktop-accessibility.png`, `desktop-terms.png` | PASS. The privacy policy still says "UTC" in the market-insights and listing-performance paragraphs (L copy, owner F). |
| Blue "Back to Legal"; offset container | M | `public/desktop-privacy.png` | PASS |
| Mobile legal table looked complete after one column (new) | — | `public-fix/mobile-cancellation-policy-table.png` | FIXED. The table minimum width is 560px, so the next column peeks in (scrollWidth 560 vs clientWidth 348). |

### Guides, housing request, referral

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| Unbacked claims ("100+ cities", "thousands", "#1 complaint", cost ranges) | H | `public/desktop-guides_moving.png`, `desktop-guides_travel_nurse.png`, `desktop-guides_corporate_housing.png`, `desktop-accessibility.png` | PASS. None seen. |
| Grey primary CTAs that look disabled | M | same | PASS. Black and outline pills. |
| Title Case everywhere | M | same | PASS |
| Pastel section bars on `/guides/moving` | M | `public/desktop-guides_moving.png` | PASS |
| `#333` hero on `/housing-request`; Title Case | M | `public/desktop-housing_request.png`, `qa/desktop-qa_f_housing_request.png` | PASS. The amenity checkbox labels ("Air Conditioning") come from the shared amenity list in Title Case (L). |
| Referral reward claim | H | `public/desktop-referral.png`, `qa/mobile-qa_f_referral.png` | PASS. "Referrals do not come with rewards or credits" (D6). |
| `#333` hero, amber, 28px buttons on `/referral` | M | same | PASS |

### `/market-insights`

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| Inter on slate-50 | M | `public-fix/desktop-market_insights.png` | PASS. Instrument Sans. |
| 28px buttons; mobile wrap | M | `public-fix/desktop-market_insights.png`, `public-fix/mobile-market_insights.png` | PASS. 40px pills. |
| Two empty-state treatments ("Limited data" as a bold value) | M | `public-fix/desktop-market_insights.png`, `qa/desktop-qa_f_market_insights_data.png` | FIXED. One body-text empty state. "Loading cities…" is still shown, because there is no backend (BLOCKED). |

### Onboarding, billing, 404

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| `/onboarding` in the system font; logo at x=25 | M | `qa/desktop-qa_i_onboarding.png` | PASS |
| Billing pages without nav or footer; "Loading" plus "Sign in" | M | `public/desktop-billing_cancel.png`, `qa/desktop-qa_f_billing_success.png` | PASS |
| 404 off-brand, `#1B2A6B` | M | `public/desktop-does_not_exist.png` | PASS. `grep -i 1B2A6B` finds 0 matches. |

### Dashboard

| 05 item | Sev | Screenshot | Result |
|---|---|---|---|
| "Component library" visible to every role | M | `qa/desktop-qa_g_landlord_home.png` | PASS. `componentLibraryAllowed` shows it only to admins or when `NODE_ENV !== "production"`. The harness runs in dev, so it is visible there. |
| Dashboard in the system font vs Instrument Sans | M | all `qa/*-pane.png` | KEPT. 00-plan C8 and 01 rule 1 make two surfaces with two densities a deliberate choice. |
| Filled vs outline sidebar icons | M | `qa/desktop-qa_g_landlord_home.png` | PASS. Every rail icon, footer included, is filled. |
| Landlord home: card heights differ, empty right column, "UTC days" | M | `qa/desktop-qa_g_landlord_home-pane.png`, `qa/mobile-qa_g_landlord_home-pane.png` | PASS. The cards end level, Recent messages fills the right column, and the copy says "Last 30 days". Footers such as "Environment: development…", "2 loaded" and "All portfolio records loaded" are engineering copy (L). |
| Listings: identity panel at 16px; blue "Review paid access"; mobile footnote clipped | M | `qa/desktop-qa_g_landlord_listings-pane.png`, `qa/mobile-qa_g_landlord_listings-pane.png` | PASS for type size and mobile clipping. The blue link is KEPT: `#205bc5` is Globe's `.ds-link` token (01 §2.2). |
| Listings/new: mixed fields, Title Case, 1150px fields, two button shapes | M | `qa/desktop-qa_g_listing_new.png`, `qa/mobile-qa_g_listing_new.png` | PASS. One field style, sentence case, about 680px column, dashboard 8px buttons throughout. |
| Messages: "Blocked Users"; pane offset (L) | L | `qa/desktop-qa_c_inbox_landlord.png`, `qa/desktop-qa_c_thread_landlord.png` | PASS |
| Screening shows tenant copy to a landlord (unclear) | — | `qa/desktop-qa_i_rental_tools_screening_landlord.png`, `qa/desktop-qa_i_rental_tools_screening_tenant.png` | PASS. Each role gets its own copy. |
| Design-system ghost button overflows on mobile | — | `qa/mobile-qa_v_component_library-pane.png` | PASS. No page overflow. |
| Analytics select chevron touching the value (new) | — | `qa-fix/desktop-qa_g_landlord_analytics-pane.png` | FIXED. `.ds-select-trigger` has a 10px gap. The heavy UTC methodology copy on this page is pre-existing (L). |

## New routes

| Route | Screenshot | Result |
|---|---|---|
| `/waitlist` | `public/desktop-waitlist.png`, `public/mobile-waitlist.png` | PASS. The selected segment uses an outline. |
| `/cancellation-policy` (draft) | `public/desktop-cancellation_policy.png`, `public-fix/mobile-cancellation-policy-table.png` | PASS |
| `/community-guidelines` (draft) | `public/desktop-community_guidelines.png` | PASS |
| `/copyright` (draft) | `public/desktop-copyright.png` | PASS |
| `/host-terms` (draft) | `public/desktop-host_terms.png` | PASS |
| `/nondiscrimination` (draft) | `public/desktop-nondiscrimination.png` | PASS |
| D9 check on the drafts | `public/desktop-legal.png`, footer on every page | PASS. `/legal` lists 4 policies and the footer does not link the drafts. |
| Notifications | `qa/desktop-qa_d_notifications_landlord.png`, `qa/mobile-qa_d_notifications_landlord.png` | PASS |
| Settings | `qa/desktop-qa_d_settings_landlord-pane.png`, `qa/mobile-qa_d_settings_landlord-pane.png` | PASS. The lead-email selects are native. They match the requests page (L). |
| Landlord calendar | `qa/desktop-qa_b_host_calendar.png`, `qa/mobile-qa_b_host_calendar.png` | PASS. The timeline scrolls horizontally inside its card. |
| Admin audit | `qa/desktop-qa_e_admin_audit.png`, `qa/mobile-qa_e_admin_audit.png` | PASS |
| Admin waitlist | `qa/desktop-qa_e_admin_waitlist.png`, `qa/mobile-qa_e_admin_waitlist.png` | PASS |
| Admin bookings | `qa/desktop-qa_e_admin_bookings.png`, `qa/mobile-qa_e_admin_bookings.png` | PASS |
| Admin overview | `qa/desktop-qa_e_admin_overview-pane.png`, `qa/mobile-qa_e_admin_overview-pane.png` | PASS |
| `/account/security` | `qa/desktop-qa_qa_account_security.png`, `qa/mobile-qa_qa_account_security.png` | PASS for layout. The "Where you're logged in" session list is empty: BLOCKED, because Better Auth's list endpoints need a backend. |
| `/sign-in`, `/sign-up` | `public/desktop-sign_in.png`, `public/desktop-sign_up.png` (plus mobile) | PASS. Email-code form with "Use a password instead". Google is hidden (D3). The Turnstile widget is BLOCKED: no site key, and the host is unreachable. |
| Listing detail, profiles, account and wishlist with data | `qa/*-qa_f2_listing_detail.png`, `qa/desktop-qa_f2_landlord_profile.png`, `qa/desktop-qa_f2_traveler_profile.png`, `qa/desktop-qa_i_account.png`, `qa/desktop-qa_i_account_saved.png`, `qa/desktop-qa_b_account_stays.png` | PASS |
| Traveler, landlord and admin homes, requests, analytics | the matching `qa/*-pane.png` | PASS. On mobile, tables scroll inside their cards. No screen overflows the page horizontally (probe in `qa/report-*.json`). |

## Fixes made in this phase

- **25567f5:** `/cities` aligned to the public look; one market-insights empty state; the legal table peeks on mobile.
- **3e9f982:** the QA harness was broken by the integration. `/qa` returned 500 because the B, C and D screens imported `app/listings/[id]/page.tsx`, which is now a server page with `generateMetadata`. Those screens now render `ListingClient`. Added the `qa-account-security` screen.
- **c1f522f:** the mobile stay-request order; the dashboard select-chevron gap.

## Reduced-motion pass

Playwright with `reducedMotion: "reduce"`. `document.getAnimations()` was counted 3s after load.

| Page | Build | Animations | Running |
|---|---|---|---|
| `/` | production | 0 | 0 |
| `/search` | production | 0 | 0 |
| `/qa/g-landlord-home` (dashboard) | dev harness | 0 | 0 |
| `/qa/d-shell-landlord-home` (dashboard) | dev harness | 0 | 0 |

Result: PASS.

## Keyboard focus pass

Each page was tabbed through from load. At each stop the check was whether the focused element shows an outline or box-shadow ring.

- **`/contact` (production):** PASS.
  - Order: logo → For property owners → account menu → name → email → subject → message → Send message → View your cases → Browse resources → footer.
  - Every stop shows a ring.
- **`/waitlist` (production):** PASS.
  - Order: header → Traveler / Property owner / Both → email → name → Join the waitlist → privacy link → 4 FAQ `summary` items → footer.
  - Both inputs have `<label>`s ("Email", "Name (optional)").
- **`/sign-in` (production):** PASS.
  - Focus starts in the email field.
  - Order: Use a password instead → Create an account → Terms → Privacy Policy → Continue browsing rentals → logo → email.
  - "Continue with email" is disabled until an email is entered, so it is skipped as expected.
- **`/qa/g-listing-new` (dev harness):** PASS.
  - Order: Skip to content → logo → page finder → bar actions → 18 rail links → Collapse sidebar → Close → Listing title → Property type → Description → Continue.
  - Every stop shows a ring. The only ringless stops are `nextjs-portal`, the Next dev overlay, which does not exist in production.
- **Note:** public pages have no skip link (the dashboard has one). L.

## Blocked by the sandbox

- **OSM map tiles:** maps render grey.
- **Turnstile widget:** no key, and the host is unreachable.
- **Ably presence and realtime:** no key. The typing and presence UI is shown from fixtures only.
- **Mux playback and upload.**
- **Resend email delivery.**
- **Better Auth over HTTP:** the session list on `/account/security`, the sign-in round trip and Google OAuth.
- **Market-insights rent-by-city:** shows "Loading cities…" without a backend.
- **Every data screen** was checked against recorded fixtures, not a seeded backend. Re-run against a seeded backend (operator item).
- **Harness fixture gap:** most screens log `[qa] no fixture for query notifications:unreadCount`, so the bell stays in its loading state. `a-guided-signed-in` also lacks `geo:capabilities`.
