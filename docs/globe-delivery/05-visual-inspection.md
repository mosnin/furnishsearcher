# 05 - Visual inspection of Globe as it renders today

Branch `claude/kind-bell-7si9ym` (tree identical to Globe, `codex/furnished-finder-parity` @ 2c35c62). Inspected 2026-12-18.

## 1. Method and limits

- Globe's own preview (`docs/local-preview.md`, `scripts/local-preview.mjs`, `app/local-preview`, `app/api/local-preview`) is not usable here. It requires `.env.local` with an anonymous local Convex deployment, `.clerk/.tmp/keyless.json`, a reserved Clerk QA account (`../hosted-auth-session.private.json`) and live calls to `api.clerk.com`. None of those exist in this sandbox, and Clerk and Convex cloud are blocked. `/local-preview` returns 404 because the opt-in flag is not set. There is **no data-mocked demo mode** in Globe.
- Ran `next dev --webpack -p 3147` from a throwaway copy (`/tmp/.../scratchpad/globe-qa`, `node_modules` symlinked) so the main tree was never touched. Placeholder env was set only on the command line (`pk_live_` for `clerk.example.com`, `sk_live_placeholder`, `https://placeholder.convex.cloud`). The installed Next is **16.4.3** (`package.json` `^16.4.3`), not 16.2. On startup, `next dev` printed a notice that this version has a known security advisory. Nobody has checked that advisory. It belongs on the upgrade list.
- Screenshots were taken with global Playwright and chromium (`--no-proxy-server`) at 1440x900 and 390x844. The browser carried the dev Clerk cookies, `sec-fetch-dest` was stripped, and every non-localhost request was aborted. Each page was scrolled before its full-page shot. The Next dev indicator (`nextjs-portal`) was hidden.
- **Dashboard:** `middleware.ts` `auth.protect()` redirects to the blocked Clerk host. On top of that, `app/dashboard/layout.tsx:82` renders "Opening your workspace…" until Clerk and Convex resolve. To see the dashboard chrome, the **scratch copy only** was patched in two places: protection was disabled, and the layout got a fake `{role}` user. The pages themselves still had no Convex data, so they show loading states.
- **Capture limit:** the dashboard main pane scrolls inside its own element, so full-page shots stop at 900px. Content below the fold was not seen (for example the bottom of `/dashboard/design-system` "Metric states").
- Screenshots: 112 PNGs plus JSON reports (console errors, overflow probe, blocked hosts) in `/tmp/claude-0/s/642927611377/scratchpad/globe-shots/`. Every image cited below was looked at.
- The dev server was stopped and the scratch copy, including its `.next`, was deleted. `git status` shows only `docs/globe-delivery/`.

### Sandbox artifacts (not defects)

- Every page logs `ClerkRuntimeError: failed_to_load_clerk_js` plus a failed Convex WebSocket. Both come from the blocked hosts.
- Several areas never get past their loading state because Convex never answers:
  - Skeletons: `/` (listing carousel), `/listings/[id]`, `/landlords/[id]`, `/account`, `/account/saved`, `/account/stays`, `/search`.
  - Loading text: `/listings/[id]/request` ("Opening your stay request…"), `/housing-request` and `/billing/success` ("Loading your account…"), `/travelers/[id]` ("Loading account…"), `/market-insights` ("Loading market data…", "Loading cities…"), and all dashboard data panels.
- The Clerk widget is missing on `/sign-in` and `/sign-up`, leaving a header-only card.
- The search map is grey because OSM tiles are blocked. The hero video (`videos.pexels.com`) is blocked, but the poster image renders.
- No horizontal page overflow on any route at either width (`scrollWidth == viewport`). The overflow probe only hit intentional scrollers: the home carousel, Leaflet tiles, and dashboard tables inside an `overflow-x` wrapper.
- **No real console errors other than the above.**

What could **not** be judged: real listing cards and photos, listing detail, landlord profile, account pages, inquiry thread, search results with data, and every dashboard page with data.

## 2. The main finding: Globe has two visual systems

The premium design is the `furnish-ui`/`ds-*`/`w-*` system: `components/ui-system/{public,styles,motion}.css`, `components/public-experience/*.css`, Instrument Sans, neutral greys, black pill CTAs, `PublicFrame`/`PublicHeader` in `components/public-page.tsx`. These pages use it and look consistent:

- Home
- `/blog`, `/resources`, `/cities` (hero)
- `/pricing`, `/legal`
- `/list-your-property` (except one block, D3)
- `/careers`, `/press`, `/success-stories`, `/about`, `/affiliates`
- Sign-in/up shell, onboarding
- Dashboard shell

A second, older Tailwind style ("FurnishFinder clone": `slate-*`, `blue-*`, `amber-*`, `#333` dark banners, `#1B2A6B` navy, Title Case, system/Inter font, grey low-contrast primary buttons) survives inside Globe on the routes below. This is where the "vibecoded" look comes from inside Globe itself. Count of Tailwind palette classes per file (grep for `slate-|gray-N|blue-N|amber-`):

| Route | File | Legacy classes | Symptoms seen |
|---|---|---|---|
| `/accessibility` | `app/accessibility/page.tsx` | 22 | Blue info box with a solid black circle where an icon should be. Amber "Known limitations" cards. Grey low-contrast "Search Listings" CTA. Title Case. |
| `/privacy` | `app/privacy/page.tsx` | 27 | Same legal template as cookies and terms. |
| `/cookies` | `app/cookies/page.tsx` | 20 | Blue (#2563eb-like) links and TOC. Navy left-rule quote. Coloured "Always Active"/"Optional" badges. Amber callouts. |
| `/terms` | `app/terms/page.tsx` | 4 | Blue TOC and links. The TOC "10." is not indented like 1-9. |
| `/guides/corporate-housing` | `app/guides/corporate-housing/page.tsx` | 14 | Title Case headings. Grey CTA "Browse Corporate Rentals" (looks disabled). |
| `/guides/travel-nurse` | `app/guides/travel-nurse/page.tsx` | 14 | Same CTA pattern. Grey-header Q&A cards. |
| `/guides/moving` | `app/guides/moving/page.tsx` | 9 | Pastel colour-coded section bars (blue, yellow, green, purple). Same grey CTA. |
| `/contact` | `app/contact/page.tsx` | 16 | Mixed field styles (see D7). Uppercase tracked micro-labels. Off-palette icon tints (blue, green, amber). |
| `/housing-request` | `app/housing-request/page.tsx` | 14 | Full-width `#333` hero band. "Submit a Housing Request" Title Case in Inter. Blue-tinted subtitle. |
| `/referral` | `app/referral/page.tsx` | 21 | `#333` hero with amber "Earn rewards." and an amber pill. Inter. Title Case ("How It Works", "Sign Up Free"). Slate copy. |
| `/market-insights` | `app/market-insights/page.tsx` | 14 | Whole page in Inter on a slate-50 background. shadcn `Card`. Undersized buttons. |
| `/billing/success`, `/billing/cancel` | `app/billing/*/page.tsx` | 4 each | No navbar or footer. Inter. `bg-slate-50`. Red-circle icon. Not Globe. |
| 404 | `app/not-found.tsx` | n/a | No navbar or footer. Inter. Grey "404" numeral. Uses `bg-[#1B2A6B]` (renders dark grey). "Page Not Found" / "Go Home" / "Browse Listings" in Title Case. |
| `/search/guided` | `app/search/guided/page.tsx` | 7 | Native checkbox, native date inputs and a native select, mixed with Globe's custom selects and chips. |

`#1B2A6B` also appears in 4 tsx files (`grep -rn 1B2A6B app components`). The cleanup should move each of these onto `PublicFrame` + `PublicHeader` + `ds-*`/`public-content-*` classes and the Instrument Sans stack, following `/legal`, `/pricing` and `/resources`.

## 3. Defects by route

Severity: **H** looks broken or is a false or legal claim, **M** visibly inconsistent, **L** polish.

### Home `/`
- L: The mobile footer bottom bar wraps "Cookies" onto its own orphan line (390px).
- L: The "List your property" link in the dark section uses the default link blue, the only blue on the page.
- Sandbox: the carousel shows 3 skeletons. The desktop row stops at 3 cards with empty space to the right, which is expected while loading.

### `/search`
- **H:** The "Search this map area" button sits on top of Leaflet's zoom "+" control, at the top-left of the map on both desktop and mobile. Source: `app/search/page.tsx:338` (`flex gap-2 mb-2` toolbar rendered over the map). It needs its own offset, or the zoom control should move to `topright`.
- M: Skeleton cards use a blue-grey fill (`#e9edf3`-ish), while home and listing skeletons are neutral `#f5f5f5`.
- M: The "Filters" pill (about 40px) is shorter than the header search pill (about 48px) next to it, and its baseline is misaligned. "Save search" is 12px grey text floating mid-bar.
- M (mobile): The map is stacked below all the result cards, so the user scrolls past the whole list to reach it. "Save search" floats centred between Filters and the view icons.
- L: The H1 "Searching… · All locations" is shown as small body text.

### `/search/guided`
- **H:** The price range slider has no visible thumbs. Only a black rule shows. `components/listing-filters.tsx:14` renders Base UI `Slider` thumbs, but the only CSS is `.w-price-slider{height:22px}` (`experience.css`). Track, indicator and thumbs are unstyled. The "Minimum" and "Maximum" boxes sit at opposite edges with about 800px between them on desktop.
- M: A duplicate "globe" wordmark sits as plain text above the H1, under the navbar logo.
- M: Native `<input type=checkbox>`, native date pickers and a native select ("Date flexibility") sit next to custom chips and custom selects (Pets, Utilities, Parking). The date inputs have different widths (Move-in narrower than Move-out). The city input has no placeholder.
- M: The page has no footer, unlike every other public page.
- L: Body copy reads like engineering notes ("This is a search tool with one request at a time", "through Convex and its model providers").
- L: The disabled "Review my search" uses a grey fill that looks like a broken button.

### `/listings/[id]`, `/listings/[id]/request`, `/landlords/[id]`, `/travelers/[id]`, `/account*`
- Skeletons only (sandbox). The skeleton geometry is clean.
- M: The loading states on `/listings/[id]/request` ("Opening your stay request…", centred bare text in a 600px-tall void) and `/travelers/[id]` ("Loading account…") are unstyled text. Every other Globe surface uses skeletons.

### `/cities`
- M: The "Browse cities" section content starts at x=160, the hero at x=152, and the CTA section at x=152 (desktop). On mobile it is 12px versus 16px. The container widths do not match.
- M: The "All States" select uses a larger font and a different height from the search input and the sort segmented control beside it.
- L: The CTA buttons ("Search rentals", "Create a housing request") are about 28px tall, smaller than the CTAs on `/pricing` and the home page.
- L: The H2 "Browse cities for your monthly rental search" is followed by "Click any city…" in slate-blue grey (legacy palette).

### `/list-your-property`
- **H:** The "From draft to your next tenant" steps render as raw unstyled text: "01" / title / description stacked in body font with no spacing. `app/list-your-property/page.tsx:117` uses `className="public-workflow"`, and **no CSS rule exists for `.public-workflow`** anywhere.
- M: The benefits grid has 4 cards in a 3-column grid, leaving an orphan card on row 2. Card titles are Title Case ("Prepare Your Listing", "Easy Listing Management") while the section headings are sentence case.
- L: The FAQ uses the browser's default `<details>` triangle markers (same on `/pricing`).

### `/pricing`
- M: "Review Landlord Pro checkout" / "Review Landlord Premium checkout" are full-width slabs about 28px tall with 12px text. They feel cramped compared with the pill CTAs elsewhere.
- L: Default `<details>` triangles in "Questions about access".
- L: The plan cards show no price ("Review current pricing … at checkout"). This may be intentional, but it reads as unfinished on a pricing page.

### `/about`, `/careers`, `/press`, `/affiliates`, `/success-stories`
- M: The "Back to Home" link has three treatments:
  - Underlined and centred (`/about`, `/success-stories`).
  - Underlined and left-aligned (`/careers`, `/press`, `/affiliates`).
  - Small with an arrow (`/accessibility`, guides).
  - The Globe pages (`/blog`, `/resources`, `/pricing`, `/legal`) have none.

  Pick one: drop it, or use a single small arrow link.
- M: The header block starts at x=272, but the cards below are at x=288 (`/careers`, `/press`) or the form at x=384 (`/affiliates`). Edges are misaligned.
- M (`/affiliates`): Title Case field labels ("Full Name", "Email Address", "Website or Social Profile") versus sentence case elsewhere. The form band is blue-tinted `#f7f9fb` directly above the warm-grey `#f5f5f5` footer, two greys touching.
- L: The empty states ("No published openings", "No published stories yet", "No press coverage…") are well done. These pages are linked from the footer although empty. That is a content decision, not a visual one.

### `/contact`
- M: Name and Email inputs are about 32px tall with a dark 1px border. The Subject select is about 40px with a light border. The textarea has a dark border. Three different field styles in one form.
- M: Placeholder text ("Jane Smith", "jane@example.com") is the same weight and near the same colour as entered text, so it reads as prefilled.
- M: The "Send Message" button is about 28px tall, shorter than the inputs. Title Case "Contact Us" / "Send Message".
- L: The right-column info cards use uppercase tracked labels and blue, green and amber icon chips that appear nowhere else in Globe.

### `/accessibility`, `/cookies`, `/privacy`, `/terms` (legal template)
- **H (content):** The contact email is `accessibility@furnishfinder.com` (`app/accessibility/page.tsx:194-197`) and `privacy@furnishfinder.com` (`app/cookies/page.tsx:257-260`, `app/privacy/page.tsx:357-380`). That is a **competitor's domain**. `app/referral/page.tsx:53` falls back to `https://furnishfinder.com` for the referral URL.
- **H (content):** `/cookies` says the site uses "Google Analytics … Mapbox … and Stripe" (`app/cookies/page.tsx:197-198`). Globe uses Leaflet/OSM and Creem (per `.env.example`). This is unverified at best.
- **H (content):** `/terms` §5 says "Landlords may list one property at no cost … globe will never add hidden fees" (`app/terms/page.tsx:41`). `/pricing` and `/list-your-property` say a paid subscription is required to publish. It also names "globe, Inc." (`:17`) as the contracting entity. Unknown whether that entity exists.
- M: The legal template uses blue links and TOC, a navy rule, a black-circle placeholder icon (`/accessibility` WCAG box) and amber notes. It also promises response times ("within 2 business days", `accessibility/page.tsx:186`; "within one business day", `terms/page.tsx:139`).
- M: The "Back to Legal" link is blue, top-left. The page container is offset relative to the header.
- L: The `/terms` TOC item "10." hangs 6px left of items 1-9.
- `/legal` index (Globe style) is clean.

### Guides (`/guides/*`)
- **H (content):** Unbacked claims:
  - "Browse furnished rentals in 100+ cities — no booking fees" (`app/guides/moving/page.tsx:192`).
  - "Internet issues are the #1 complaint …" (`:163`).
  - "Pro Tips from Experienced Renters".
  - "Many landlords on globe specialize in travel nurse housing" (travel-nurse).
  - "Browse thousands of furnished rentals" (`app/accessibility/page.tsx:263`).
  - Cost tables ("$4,500–$7,000+", "saves … $1,500–$3,000 per month").
- M: The primary CTAs are light-grey fills with dark text (`Browse Corporate Rentals`, `Find Your Next Home`, `Search Near Hospitals`, `Search Listings`). They look disabled next to the white outlined secondary.
- M: Title Case everywhere ("Corporate Housing 101", "How to Choose the Right Corporate Housing"). Globe uses sentence case.
- M (`/guides/moving`): The pastel colour-coded section bars (blue, yellow, green, purple) are off-palette.
- L (mobile `/guides/corporate-housing`): The 3-column comparison table squeezes to about 90px columns with 6-8-line rows. Use stacked rows or a horizontal scroller.
- L: The header block (x=215) and the article column (x=228) are 13px apart.

### `/housing-request`
- M: A `#333` full-bleed hero band with Inter type and a slate/blue subtitle, under Globe's white navbar. It is the only dark hero besides `/referral`, and it clashes. "Submit a Housing Request" is Title Case.
- Sandbox: the card shows "Loading your account…". As a loading state it is bare centred text.

### `/referral`
- **H (content):** "Every successful referral earns you a month of Pro features — free" / "you both get 1 month of Pro free" (`app/referral/page.tsx:94,122`). `convex/referrals.ts` `markConverted` (`:83-106`) only sets `status: "converted"`. Nothing grants Pro time. The claim is not backed by code.
- M: `#333` hero, amber accent text and pill, Inter, Title Case "How It Works", "Get Your Link", "Sign Up Free", "Sign In", "Program Terms". Small 28px buttons. A blue-grey band behind "Program Terms" above the warm-grey footer.

### `/market-insights`
- M: The whole page is in Inter on slate-50, not Instrument Sans. `CardContent` uses `text-slate-500` (`app/market-insights/page.tsx:35-37`).
- M: The "View market" and "All markets" buttons (about 28px) are much shorter than the City input (38px) and State select (36px) on the same row. On mobile, "All markets" drops onto its own line under the select.
- M: Two "Limited data" cards with a 24px bold value next to cards that say "Not enough recorded search activity…" in body text. Two ways of showing one empty state.
- L: Methodology copy is engineering text in the UI ("Pagination, sorting and reactive updates do not create another observation … Do Not Track and Global Privacy Control are respected"). Move it to a footnote or disclosure.
- Sandbox: "Loading market data…", "Loading cities…".

### `/sign-in`, `/sign-up`
- Sandbox: the Clerk form is absent. With it absent, the card is header-only and floats mid-page with about 300px of empty space above it, and "Continue browsing rentals" is pinned at the bottom.
- Note for the Better Auth migration: `components/auth-frame.tsx` and `components/ui-system/clerk-appearance.ts` are where the visual shell lives. The new form must fill this card.

### `/onboarding`
- M: Renders in the system/Inter stack, not Instrument Sans. The logo sits at x=25 while the site navbar logo is at x=48.
- L: The disabled "Continue" is a pale grey pill with low contrast (expected for disabled, but very faint).
- Otherwise clean, and it matches the Globe look.

### `/billing/success`, `/billing/cancel`
- M: No navbar or footer, Inter, `bg-slate-50`, shadcn-like card. `/billing/success` shows "Loading your account…" and a "Sign in" CTA at the same time.
- L: The red-circle X icon on cancel is off-palette.

### 404 (`app/not-found.tsx`)
- M: Fully off-brand: no navbar or footer, Inter, "Page Not Found" / "Go Home" / "Browse Listings" in Title Case, and a hard-coded `bg-[#1B2A6B]` on the button.

### `/local-preview`
- Returns 404 without the opt-in flag. Expected.

### Dashboard (chrome only; data panels empty in sandbox)
- **M: "Component library" (`/dashboard/design-system`) is in the user-facing sidebar footer for every role** (`components/dashboard/navigation.ts:141-145`). It is an internal gallery and should be hidden outside development or admin.
- M: The dashboard typeface is Inter/system while the public site is Instrument Sans. The shell is internally consistent, but the transition from the public header to the dashboard is visible. Unknown whether this was intentional (Company OS look). `01-design-language.md` should rule on it.
- M: Sidebar icons mix filled (Workspace and Manage groups) and outline (footer group: Add listing, Profile, Market insights, Browse rentals, Component library, Collapse).
- M (`/dashboard/landlord`): The "Rental activity" and "Recent portfolio" cards end at different heights (614 vs 624px). "Recent messages" leaves the right column empty. "Last 30 UTC days" exposes implementation detail.
- M (`/dashboard/landlord/listings`): The "Owner identity verification" panel uses 16px body text while the rest of the page is 13-14px. "Review paid access" is a blue link (off-palette). On mobile, the footnote is cut at the right edge ("…Review paid") and the table shows only the "Property" column header.
- M (`/dashboard/landlord/listings/new`): Field styles are mixed. Title and Description are grey-filled with no border. Property Type is a white select with a dark 1px border. Labels are Title Case ("Listing Title *"). Fields stretch about 1150px wide. Back and Continue are 46px pills while the page header "Add listing" is an 8px-radius rectangle: two button shapes in one flow.
- L (`/dashboard/messages`): The filter tabs read "Blocked Users" in Title Case. The list pane starts 20px lower than the conversation pane, and its divider does not reach the top.
- Unclear (`/dashboard/rental-tools/screening`): With the faked landlord user, the page showed the tenant copy ("Wait for your owner's official screening invitation…"). The page may read the role from its own `useQuery`, which is empty here. Needs re-checking with real data before calling it a bug.
- `/dashboard/design-system`: renders. Actions, form controls, status chips and empty state are clean. The metric strip was cut off by the inner-scroll capture limit. On mobile, one ghost button overflows its card (right edge at 459px on a 390px viewport).

## 4. Cross-cutting cleanup list (priority order)

1. **Content and legal (H):**
   - Replace every `furnishfinder.com` address and URL.
   - Remove or verify the third-party list in `/cookies`.
   - Reconcile `/terms` §5 with the paid-publication model.
   - Remove the unbacked referral reward claim, or implement the reward.
   - Strip unbacked numbers from the guides: "100+ cities", "thousands", "#1 complaint", "Experienced Renters", the cost ranges, and the response-time promises.
2. **Broken rendering (H):**
   - Add `.public-workflow` styles (`/list-your-property`).
   - Style the Base UI price slider track, indicator and thumbs (`components/listing-filters.tsx`, used in the search filter dialog and `/search/guided`).
   - Fix the "Search this map area" overlap with the Leaflet zoom control.
3. **Unify the legacy routes onto Globe's system (M):** `accessibility`, `privacy`, `cookies`, `terms`, the three guides, `contact`, `housing-request`, `referral`, `market-insights`, `billing/*`, `not-found`, `search/guided`.
   - Use the `PublicFrame`/`PublicHeader` layout, Instrument Sans and the neutral palette.
   - Use black pill primary and outlined pill secondary buttons, at Globe's standard size (not 28px).
   - Sentence case throughout.
   - No blue links, no `#333` hero bands, no `#1B2A6B`.
4. **Consistency (M):**
   - One "back" link pattern, or none.
   - One container width per page, so edges line up.
   - One input style (height, border, placeholder colour).
   - One skeleton colour.
   - Styled `<details>` markers.
   - Styled loading states instead of bare text.
   - Consistent sidebar icon weight.
   - Hide "Component library" from end users.
5. **Mobile (M/L):**
   - Footer bottom-bar wrap.
   - Map placement on `/search`.
   - Market-insights button wrap.
   - Guide comparison table.
   - Dashboard listings footnote clipping.
   - Cities section padding.

## 5. Re-verify once data is available

Listing cards with real photos and prices; the listing detail gallery and booking panel; landlord and traveler profiles; account saved/stays; the search results grid, map pins and price histogram; every dashboard panel with data; the Clerk (later Better Auth) forms inside `auth-frame`. Use the same script (`/tmp/claude-0/s/642927611377/scratchpad/qa/shot.cjs`) against a seeded local backend.
