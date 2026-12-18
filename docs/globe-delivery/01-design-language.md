# Globe design language

Status: reference spec for extending Globe's UI without drift. Written from source reading of the restored Globe tree (branch `claude/kind-bell-7si9ym`, identical to `codex/furnished-finder-parity` @ `2c35c62`). No browser rendering was possible in this sandbox (external hosts blocked), so every visual claim below comes from CSS and TSX. Items marked **Unverified** need a browser check.

The UI on commit `3f6a066` (the old pre-Globe rebuild) is not a design source. Only its features may be ported, and they must be restyled in the vocabulary below.

---

## 0. Rules for later engineers

1. **Two surfaces, two densities.** Public pages use the `w-*` vocabulary: Instrument Sans at 16px, pill controls, borderless photo cards and black CTAs. Role dashboards (tenant, landlord and admin) use the `ds-*` vocabulary: a compact "paper" look with the system font at 13px, 8px controls and 12px panels. Do not mix them inside one surface.
2. **Monochrome interface.** All color comes from the globe mark, photos and the semantic status tones. Do not add brand blues or navy, and do not add colored buttons. The primary action is black on public pages (`#000`) and charcoal in dashboards (`#303030`).
3. **Canonical primitives.** Dashboards use `components/ui-system/primitives.tsx`, which is built on Base UI. Public pages use Base UI directly with `w-*` classes. `components/ui/*` is a compatibility shim for existing consumers, not a place for new work. Do not add new Radix code.
4. **Icons.** Use `@phosphor-icons/react`. Use `@phosphor-icons/react/dist/ssr` in server components. Do not add new `lucide-react` imports.
5. **Motion.** Use only the tokens in `components/ui-system/motion.css` `:root`. Every new animated class must be added to the reduced-motion block in the same file. Motion must not delay state changes and must not fake data.
6. **CSS location.** Put public styles in `components/public-experience/{experience,property,account}.css` and dashboard styles in `components/ui-system/styles.css`. Do not use new Tailwind color utilities (`slate-*`, `blue-*`, `[#hex]`) for visual styling. Tailwind is fine for layout (flex, grid, gap, width).

---

## 1. Token architecture (load order matters)

`app/layout.tsx` imports the stylesheets in this order, and `<body className="furnish-ui">` puts every page under `.furnish-ui`:

| # | File | What it defines | Effective? |
|---|---|---|---|
| 1 | `app/globals.css` | shadcn HSL vars on `:root`: old navy `--primary: 221 64% 16%`, `--radius: .75rem`, `--success`. Body font is Inter/system at 15px. | **Mostly dead.** `.furnish-ui` on body re-declares the same vars and the font (see #3). It still applies to anything rendered outside `.furnish-ui`. |
| 2 | `components/ui-system/generated-tokens-v2.css` | `.furnish-ui { --ui-background:#fff; --ui-surface:#fff; --ui-text:#303030; --ui-muted:#616161; --ui-border:#8a8a8a; --ui-accent:#303030; --ui-focus:#2563eb; --ui-radius-control:8px; --ui-radius-surface:8px; --ui-motion-ms:120ms; --ui-row-height:40px }` | Yes. These are the root semantic tokens. |
| 3 | `components/ui-system/styles.css` (L1-33) | `--ds-*` tokens: `--ds-bar/--ds-rail:#fff`, `--ds-canvas:var(--ui-background)`, `--ds-raised`, `--ds-inset:#f7f7f7`, `--ds-ink`, `--ds-muted`, `--ds-line:#e8e8ed`, `--ds-line-strong:#dedee3`, `--ds-focus`. It also re-maps shadcn HSL vars to neutral greys: `--primary: 0 0% 19%` (#303030), `--muted: 0 0% 96%`, `--border: 0 0% 88%`, `--ring: 221 83% 53%`, `--radius: .5rem`. Base font is `400 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` with letter-spacing -0.1px. | Yes. Because of this, `bg-primary` is charcoal, not navy. |
| 4 | `components/ui-system/public.css` | Older `public-*` layout classes plus content-page classes (`public-content*`, `public-faq`, `public-gallery`) | Partly. See section 13. |
| 5 | `components/public-experience/experience.css` (minified, 57 lines) | Instrument Sans `@font-face` (400/500/600/700 from `/public/fonts/*.ttf`), motion tokens (duplicate), and the whole `w-*` public vocabulary | Yes |
| 6 | `components/ui-system/motion.css` | Canonical motion tokens and the 24 adapted transitions | Yes. Loads last, so it wins ties. |
| (route) | `property.css` (via `app/listings/layout.tsx`); `account.css` (via `app/account/layout.tsx` plus direct imports in `app/{legal,terms,privacy,cookies}/page.tsx`); `onboardingwizard.module.css` | Page-family styles | Yes |

Unused or provisional token sources:
- `components/ui-system/generated-tokens.css` (v1, `--ui-background:#f1f1f1`) is not imported anywhere.
- `docs/dashboard-ui/design-dna.json` matches v1/v2 values except background.
- `components/ui-system/dna.ts` is labelled `status: "provisional"` and is only consumed by `/dashboard/design-system`. Its geometry is still the source of truth for dashboard sizes: topbar 56, rail 240, control 28, input 32, radius 8, cardRadius 12, gutter 16.

`tailwind.config.ts` maps shadcn colors to the HSL vars. Its `navy` scale is re-pointed to greys (`navy-900:#202022` and so on), so `navy` is a misleading name. Its `fade-up` and `fade-in` keyframes are legacy, and no `animate-fade-*` usage was found.

---

## 2. Color

### 2.1 Public (`w-*`, Instrument Sans surfaces)
Hex values are hardcoded in CSS. No variables are used for these.

| Role | Value(s) | Where |
|---|---|---|
| Ink / body text | `#242424` (base), `#222`, `#333` | `.public-site,...{color:#242424}` (experience.css L6) |
| Muted text | `#777` (primary muted), `#888`, `#858585`, `#7a7a7a`, `#999` (labels) | card meta, footer links, property description |
| Hairline | `#eee`, `#eeeeef` (header), `#e9e9e9`, `#e8e8e8`, `#e5e5e5` | header border, section borders, filter sections |
| Fill (pills, icon buttons) | `#f0f0f0`, `#f1f1f1`, `#f3f3f3`, `#f6f6f6`, `#f7f7f7`; photo placeholder `#f4f4f4` | `.w-owner-link`, `.w-icon-button`, `.w-segmented`, `.w-footer` bg `#f7f7f7` |
| Primary CTA | `#000` bg / `#fff` text, hover `#222` | `.w-black-button`, `.w-search-submit` |
| Inverted section | `#000` bg, `#eee` heading, `#929292` body, tiles `#171717` / `#202020`, link `#3698ff` | `.w-home-story` only |
| Selected outline | `#222` / `#242424` | `.w-search-result[data-selected] .w-card-photo` outline (`.w-segmented [aria-pressed]` uses the selected-segment shadow, like `.w-date-flex` and the search pill) |
| Hero overlay | `#0009` over video | `.w-hero-shade` |
| Error | `#a82922` | `.w-search-error` |
| Saved / destructive accent | `#b93340` | `.w-property-round-action[aria-pressed]` (property.css) |
| Stay status | accepted `#187c4b`, pending `#956b16`; positive green `#087842` / `#066738` in property.css | account.css `.w-stay-status` |

### 2.2 Dashboard (`ds-*`)

| Role | Value | Source |
|---|---|---|
| Canvas / panels / bar / rail | `#fff` (the "white surface revision", styles.css ~L1244) | v2 tokens + overrides |
| Ink / muted | `#303030` / `#616161` | `--ui-text`, `--ui-muted` |
| Lines | `#e8e8ed`; strong `#dedee3`; inner rows `#ebebeb` | `--ds-line*` |
| Header/footer fills | `#fafafb` (table th, dialog header), `#fcfcfd` (widget footer), `#f7f7f7` inset | styles.css |
| Nav hover / active | `#efeff2` / `#fff` + `0 1px 3px #00000008` | `.dashboard-nav-link` |
| Search field in bar | `#f5f5f7` bg, `#e8e8ed` border, `#6e6e73` text | `.dashboard-bar-search` |
| Primary button | `#303030`, border `#242424`, hover `#202020`, inset highlight `inset 0 1px 0 #ffffff22` | `.ds-button--primary` |
| Secondary button | `#fff`, border `#c9c9c9`, hover `#f7f7f7` | `.ds-button--secondary` |
| Danger | `#b42318`, border `#a21d13`, hover `#921b13` | `.ds-button--danger` |
| Focus | `#2563eb` | `--ui-focus` |
| Link | `#205bc5` | `.ds-link` |
| Status tones (`Status` primitive) | neutral `#ededed`/`#555`; positive `#c5f4dd`/`#084d32`; caution `#ffebaf`/`#684b00`; critical `#fee1df`/`#8e1f17` | `.ds-status--*` |
| Chart | series 1 `#303030`, series 2 `#a4a4a4` | `.ds-chart-legend` |

### 2.3 Brand color
This is used **only** inside `public/brand/globe-mark.svg`. Outer gradient: `#fb70c0 → #ff7545 → #ff3f65 → #6658ff → #00b8a1`. Orbit gradient: `#f93b93 → #8d4eef → #198bff → #09c1c2 → #ff9c33`. Do not lift these into UI chrome.

---

## 3. Typography

### 3.1 Fonts
- **Public:** Instrument Sans, self-hosted (`public/fonts/instrument-sans-{400,500,600,700}.ttf`, OFL, `font-display: swap`). It is applied to `.public-site, .public-content, .public-results, .public-detail, .public-auth, .w-header, .w-footer, .w-search-popover, .w-account-menu` with base `16px/1.5` and letter-spacing `-.25px` (experience.css L6). It is also set explicitly on `.w-auth-dialog`, `.w-filter-dialog`, `.w-property`, `.w-account-site` and the booking card, because portals render outside `.public-site`.
- **Dashboard:** system stack `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` at `13px/1.5`, letter-spacing `-0.1px` (styles.css L26).
- **Wordmark:** lowercase `globe` rendered as HTML text in `components/brand.tsx`: `fontSize: size*.88`, `fontWeight: 560`, `letterSpacing: -.065em`. Color inherits.

### 3.2 Public scale (observed)

| Use | Size / weight / tracking | Selector |
|---|---|---|
| Hero h1 | `clamp(30px,3.4vw,52px)` / 500 / -1.8px, lh 1.2; mobile 34px | `.w-hero-copy h1` |
| Content page h1 | `clamp(32px,4.5vw,52px)` / 600 / -2px, lh 1.08 | `.public-content-header h1` |
| Story h2 | 36px / 500 / -1px (30px ≤1150) | `.w-home-story h2` |
| Content section h2 | 28px / 600 / -1px | `.public-content-section > h2` |
| Property h1 | 26px / 600 / -0.7px | `.w-property-heading h1` |
| Property price | 27px / 600 / -0.8px | `.w-property-price strong` |
| Dialog title | 24px / 500 / -0.8px | `.w-auth-dialog`, `.w-filter-dialog` headers |
| Property section h2 | 23px / 600 / -0.5px | `.w-property-section > h2` |
| Guests title | 20px / 500 | `.w-guests h2` |
| Hero sub / lead | 18px / 400; content lead 17px `#616161` lh 1.6 | |
| Body, section h3, list strong | 16px / 500 for headings, 400 for body | `.w-destinations strong`, `.w-filters h3` |
| Card title / meta | 14px / 500 / -0.35px; meta 14px `#777` | `.w-card-copy` |
| Controls (pills, menu) | 14px / 500 | `.w-owner-link`, `.w-account-menu > a` |
| Small | 12px (location, date foot, footer bottom) | |
| Micro label | 11px / 500 / +1.5px uppercase `#999` | `.w-account-group > h2` |

Weights in use: **400, 500, 600**. 700 is loaded but not used by `w-*` CSS.

### 3.3 Dashboard scale

| Use | Value |
|---|---|
| Page h1 | 20px / 650 / -0.5px (overridden to -0.7px at `.dashboard-main h1`); 19px ≤540 |
| Metric value | 25px / 550, tabular-nums (23px ≤540) |
| Dialog title | 14px / 600 |
| Widget h2, tab, body | 13px / 600 (widget), 13px (tab) |
| Button, field label, table cell | 12px / 550 (button), 500 (label) |
| Caption, th, status, nav group label | 11px / 550 (th), 500 (status) |

Weights in use: **400, 500, 550, 600, 650**. Do not use Tailwind `font-bold` (700) in dashboards. It currently appears 106 times across `app/` and `components/`, which is drift.

---

## 4. Spacing, radius, elevation

There is no spacing token scale. Values are literal px. Follow these conventions:

**Public layout**
- Horizontal gutter: 48px desktop, 24px at ≤1150px, 20px at ≤760px. Used in `.w-header`, `.w-property-showcase`, `.w-search-tools`, `.public-results-*` and `.w-footer-*`.
- Header height: 72px. At ≤760 with search it is 112px (two rows: 30px + 50px); without search it is 64px.
- Max widths: property `min(1180px, 100% - 96px)`; content `1200px` with 32px padding; account column `min(670px, 100% - 40px)`.
- Vertical rhythm: home story `72px/80px`; property section `38px` with a top hairline; content header `76px 0 52px`; content section `padding-top:64px`.
- Grid gaps: results `32px 16px` (row/column); strip `16px` (5 columns, then 4 at ≤1150, then 76% width at ≤760); story features `48px 36px`; footer `32px`.

**Dashboard layout**
- Grid `240px | 1fr` × `56px | 1fr` (64px rail when collapsed).
- Main padding `20px 24px 40px`, max-width 1440px. Mobile padding is `18px 16px 32px`.
- Page gap 20px. Widget header `16px 18px 12px`, body `0 18px 18px`.

**Radius**

| Public | | Dashboard | |
|---|---|---|---|
| Pill controls (buttons, segmented, search pill, filter chips) | 30–60px (fully round) | Controls (button, input, select) | 8px |
| Icon buttons, counters, avatar, calendar day | 50% | Panel / metrics / dialog | 12px |
| Photo, card image, stay card | 12px | Popup / menu | 10px |
| Booking card | 14px | Option row | 6px |
| Account menu | 14px | Status pill | 5px |
| Map container | 18px | Checkbox | 4px |
| Search popover | 22px | Skeleton | 4px |
| Auth / filter dialog | 24px | | |
| Account card | 8px | | |

**Elevation** is very soft and always neutral black alpha:
- Public. Search pill `0 2px 8px #0000000d`. Popover `0 12px 40px #00000012, 0 2px 5px #0000000b`. Account menu `0 2px 12px #00000013`. Booking card `0 2px 5px #0000000b, 0 4px 13px #00000005`. Gallery `0 5px 12px #0000000c`. Selected segment `0 1px 5px #0002`.
- Dashboard. Panel `0 1px 3px #00000003` (effectively a border-only surface). Popup `0 5px 18px #00000021`. Dialog `0 16px 60px #0003`. Backdrop `#0006`.
- Rule: product cards on public pages have **no** border and **no** shadow. Only the photo carries a radius (`.w-site .public-rental-card{border:0;box-shadow:none}`).

---

## 5. The "globe" motif

The motif is **not** a rendered 3D globe. No WebGL, three.js, canvas or animated sphere exists anywhere in the tree. "globe" is the product brand, and it shows up in three ways:

1. **The mark.** `public/brand/globe-mark.svg` is an original vector of open orbital ribbons around a tilted orb, with the gradients listed in section 2.3. Its provenance and prompt are in `public/brand/README.md`, which also keeps `globe-concept.png` as the concept. It is the only multicolor element in the UI.
2. **The wordmark.** Lowercase `globe` is set in HTML text next to the mark (`Brand` in `components/brand.tsx`). `aria-label="globe"` sits on the wrapper and the mark itself is decorative.
3. **Placement.**

| Surface | Code | Size |
|---|---|---|
| Public header | `components/navbar.tsx` `<Brand size={34}/>` in `.w-brand` | 34 |
| Footer | `components/footer.tsx` `<GlobeMark size={36}/>` (mark only, link labelled "globe home"); wordmark is text in `.w-footer-social strong` | 36 |
| Dashboard bar | `app/dashboard/layout.tsx` `.dashboard-brand` (wordmark hidden ≤540px via `.dashboard-brand .globe-brand > span{display:none}`) | — |
| Auth frame | `components/auth-frame.tsx` `<Brand size={40}/>` | 40 |
| Onboarding header | `app/onboarding/layout.tsx` `<Brand size={34}/>` | 34 |
| Favicon | `app/icon.svg` | — |

Metadata uses lowercase "globe" in the title template `%s | globe` (`app/layout.tsx`). The hero is a muted, looping Pexels video with a local poster (`public/media/globe-hero-poster.jpg`, `components/hero.tsx`). The video only loads when reduced motion is off. Its source host (`videos.pexels.com`) is external, so production depends on that host. Provenance is in `public/media/source.json`.

---

## 6. Iconography

- **Canonical:** `@phosphor-icons/react` 2.1.10. `dna.ts` sets the rule "filled navigation, regular actions". Dashboard nav renders `<item.icon weight="fill"/>` (`app/dashboard/layout.tsx` L164, L357). Actions use regular weight.
- **Public sizes:** header menu 21, carousel arrows 19, heart 26 (`weight` toggles `fill`/`regular` on saved), story feature 20 in a 40×40 `#171717` tile. **Dashboard sizes:** nav 16 (CSS-forced), inline action 14, dialog close 16, caret 12.
- **Server components** must import from `@phosphor-icons/react/dist/ssr` (example: `app/page.tsx`).
- **Drift:** `lucide-react` is still imported by 44 files. Notable ones are `app/listings/[id]/page.tsx` (amenity icons such as Wifi and WashingMachine), `app/search/page.tsx`, `app/error.tsx`, the dashboard billing/messages/listing editor pages and `components/dashboard/mobile-nav.tsx`. Replace them with Phosphor equivalents when you touch these files.

---

## 7. Component library

### 7.1 Canonical: `components/ui-system/primitives.tsx` (Base UI 1.9.0 + `ds-*` CSS)
- `Button` (variants primary|secondary|ghost|danger, size default|icon) and `ActionLink` (Next `Link` with button styling).
- `Input`, `SelectField` (labelled Base UI Select in a `furnish-ui ds-portal`), `CheckField`.
- `Panel`, `Widget` (title, description, action, then body).
- `PageHeader` (eyebrow, title, description, action).
- `Status` (tone neutral|positive|caution|critical), `Metric` (label, value, detail, loading). Metric uses `NumberPop` and shows `ds-skeleton` while loading.
- `Empty` (title, body, action), `ViewTabs` (Base UI Tabs with sliding `ds-tab-indicator`), `Modal` (Base UI Dialog with header bar and ghost close button).

25 files import it. The living specimen page is `/dashboard/design-system` (`app/dashboard/design-system/page.tsx`), which includes `MotionSamples`.

### 7.2 Compatibility shim: `components/ui/*`
This keeps the shadcn API over Base UI and `ds-*` classes: button (cva to `ds-button--*`, `asChild` via Radix `Slot`), input, dialog (`ds-dialog ds-legacy-dialog`), select, tabs (`ds-segmented-list` + indicator), switch, checkbox, tooltip, avatar, separator, skeleton (`t-skeleton`). Card renders `ds-panel` with Tailwind padding. Badge is still pure Tailwind and includes `emerald-*`. 68 files import from it.

**Dead Radix files with zero importers:** `dropdown-menu.tsx`, `sheet.tsx`, `scroll-area.tsx`, `form.tsx`, `toast.tsx`, `toaster.tsx`. `app/layout.tsx` uses `sonner` directly. `package.json` still lists 14 `@radix-ui/*` packages. The only live Radix use is `@radix-ui/react-slot` in `components/ui/button.tsx`.

### 7.3 Public components (hand-rolled `w-*` + Base UI)
- `navbar.tsx`: Base UI `Menu` for the account menu.
- `public-experience/search-pill.tsx`: Base UI Popover with where/when/who panels.
- `listing-card.tsx`: `.w-property-card` / `.w-card-photo`.
- `public-experience/save-rental-button.tsx`: `.w-save-heart`.
- `booking-inquiry.tsx`: property popovers.
- `public-experience/property-sections.tsx`.
- `public-experience/account-state.tsx`: `AccountEmpty`, `AccountSignIn`.
- `public-page.tsx`: `PublicFrame`, `PublicHeader`.
- `auth-frame.tsx`.
- `public-experience/auth-context.tsx`: auth modal.

**Decision:** new dashboard UI uses primitives. New public UI uses `w-*` classes and Base UI, styled in the matching public CSS file. New code should not import from `components/ui/*` unless it is extending an existing consumer.

---

## 8. Layout shells

| Shell | File | Structure |
|---|---|---|
| Home | `app/page.tsx` | `.public-site.w-site` → `Navbar` (`.w-header[data-home][data-hero]`: fixed, transparent with white text over the hero until `scrollY>80`, then white with `#eeeeef` border, transition `--motion-normal`) → `Hero` (`.w-hero` 376px, video, `#0009` shade, centered copy) → `FeaturedListings` (`.w-property-showcase` horizontal snap strip with round prev/next) → `.w-home-story` (black, 2-column: pitch + owner pill link / 2×2 feature grid) → `Footer` |
| Search | `app/search/layout.tsx` | `.public-site` + `Navbar` (with `SearchPill` centered in the header), **no footer**. Page: `.public-results` → `.w-search-tools` (filter pill, save search, view toggles; ≥1300px these lift into the header row with `position:fixed`) → `.w-search-split` (cards 60% in a 3-column grid / sticky map with 18px radius) |
| Listing detail | `app/listings/layout.tsx` (+ `property.css`) | `.public-site` + Navbar + Footer. Page `.public-detail.w-property`: gallery (1.7fr/.6fr/.6fr, 490px) → `.w-property-columns` (1.7fr main / 300px+ sticky aside at `top:102px`, gap 100px) |
| Account (traveler) | `app/account/layout.tsx` (+ `account.css`) | `.public-site.w-account-site` + Navbar + Footer, 670px column, identity block, uppercase group labels, 2-column card grid |
| Content / marketing / legal | `components/public-page.tsx` `PublicFrame` | Navbar → `.public-content` → Footer. `PublicHeader` for the title. Legal pages also import `account.css` for `.w-legal-contents` / `.w-legal-document` |
| Auth pages | `components/auth-frame.tsx` | `.public-auth` → Brand 40 → `.ds-panel.public-auth-card` (h1, p, form) → "Continue browsing rentals" caption link |
| Auth modal | `components/public-experience/auth-context.tsx` | `Modal` with `className="w-auth-dialog"` (440px, 24px radius, 28px padding, 24px/500 title, white header). Opened via `usePublicAuth()(returnTo)` |
| Onboarding | `app/onboarding/layout.tsx` | Minimal header (Brand 34, hairline) + `onboardingwizard.module.css` |
| Dashboard (tenant, landlord, admin) | `app/dashboard/layout.tsx` | `.furnish-ui.dashboard-shell` grid. Bar: brand, centered ⌘K search trigger (`.dashboard-bar-search`, opens a `Modal` page finder), Clerk `UserButton`. Rail: workspace block (role icon from `public/icons/account-*.png`, role label "Traveler" / "Property owner" / "Administration", user name), nav groups from `components/dashboard/navigation.ts`, unread badge (`t-notification-badge`), rental-tools Collapsible, footer links, collapse toggle (state stored under localStorage key `furnishsearcher.dashboard.rail`). Mobile: the rail opens as a `Modal` with `.ds-mobile-drawer`. **Admin has no separate shell.** It is the same shell with `dashboardGroups("admin")`. Loading and guard states render a bare `.ds-empty` with `role=status` ("Opening your workspace…"). |

Better Auth migration note: the shells currently depend on Clerk in `navbar.tsx` (`useAuth`, `useClerk`), `dashboard/layout.tsx` (`useAuth`, `UserButton`), `auth-context.tsx` (`SignIn`), `auth-frame` consumers, `account-state.tsx` and `clerk-appearance.ts`. Replacement auth UI must:
- reuse `Modal className="w-auth-dialog"` and `AuthFrame`;
- render fields as `ds-field` + `ds-input` and the submit as `ds-button ds-button--primary w-full` (this is what `clerkAppearance` maps to today);
- use `ds-button--secondary` for social buttons, a `#e8e8ed` hairline divider and 11px muted divider text;
- replace `UserButton` with a 28px round initial avatar in the style of `.w-account-avatar`, or with a Base UI `Menu` using `.ds-menu` / `.ds-menu-item`.

---

## 9. Page-level patterns

**Page headers**
- Dashboard: `PageHeader`. Title 20/650, muted 13px description, single right-aligned action (`ActionLink variant="primary"` with a 14px Phosphor icon and a short verb, for example "Add listing" or "Manage accounts"). Optional `ViewTabs` directly below.
- Content: `PublicHeader` (large h1, 17px lead, optional `public-content-actions`).
- Property: breadcrumb, h1, fact line, round action buttons (share and save, 40px `#f3f3f3` circles), then an owner row.
- Account: identity row (40px initial circle, then name and email).

**Cards, lists, tables**
- Public listing card: square photo (12px radius, `#f4f4f4` placeholder). Save heart sits at top-right; `.w-card-tier` is a blurred `#0005` pill at top-left. Prev/next appear on hover or focus, with a 40×5px progress bar. Copy sits below with no padding box: location 12px, title 14/500 single-line ellipsis, meta 14px `#777`.
- Dashboard: `Widget` for grouped content. `.ds-metrics` is a 4-column strip of `Metric` (2 columns ≤540). `.ds-table-wrap > .ds-table` has 11px/550 `#fafafb` headers, 12px cells, hover row `#fafafa` and `.ds-property` thumb+name cells. `.ds-task-list/.ds-task-row` for queues. `.ds-message-row` for inbox previews. `.ds-directory-foot` for pagination. `.ds-filter-bar` holds filters.
- Account: `.w-account-card` (8px radius, `#eaeaea` border, 112px min height, 2-column grid) and `.w-stay-card` (12px radius, 24px padding, title 20/500, colored `.w-stay-status` text instead of a pill).

**Forms**
- Dashboard: `.ds-field` (label span 12/500 above the control) with `.ds-input` (32px high, `#8a8a8a` border, 8px radius). Also `SelectField`, `CheckField`, `.ds-switch`, `.ds-textarea` (min 96px) and native `select` styled to match. Validation is shown with `aria-invalid="true"`, which triggers `t-input-shake`; the message stays visible.
- Public: everything is pill-shaped.
  - The search pill has segments that get a selected shadow, and the popover panels resize width per panel.
  - Choices are toggle pills with `aria-pressed` (`.w-filter-pills`, `.w-segmented`, `.w-date-flex`). Counters are round 30–32px `#f1f1f1` buttons.
  - Price inputs are `#f7f7f7` 10px-radius wells. The primary submit is `.w-black-button`.
  - Dialog footers are right-aligned: text link, then black button.

**Empty, loading, error**
- Empty states: `Empty` (dashboard, `.ds-empty`) and `AccountEmpty` / `AccountSignIn` (public, `.w-account-empty` with a black button and a secondary text link). Copy follows this pattern: title states the situation, the sentence says what to do, and the action is a verb phrase.
- Loading: `Metric` skeleton, `components/ui/skeleton` (`t-skeleton rounded-md bg-muted`, pulses **once**), and status text with "…".
- Error: `app/error.tsx`, `app/dashboard/error.tsx` and `app/listings/[id]/error.tsx` are **legacy styled** (lucide icon, `#1B2A6B` buttons, Title Case). These have no Globe-style reference yet. Rebuild them as `Empty` (dashboard) or `w-account-empty` (public).
- Loading routes: `app/{market-insights,listings/[id],dashboard/profile,dashboard/landlord/analytics,dashboard/messages}/loading.tsx`. **Unverified** whether they match. Check against `t-skeleton`.

---

## 10. Motion system

### 10.1 Tokens (`components/ui-system/motion.css` `:root`, canonical)

| Token | Value |
|---|---|
| `--motion-fast` / `--motion-normal` / `--motion-enter` | 150ms / 240ms / 300ms |
| `--motion-ease` (= `--resize-ease`) | `cubic-bezier(.22,1,.36,1)` |
| `--motion-exit` | `cubic-bezier(.4,0,1,1)` |
| `--motion-distance` / `--motion-scale` / `--motion-blur` | 8px / **0.98** / 2px |
| Dropdown open/close | 240 / 150ms |
| Modal open/close | 250 / 150ms |
| Panel open/close | 280 / 180ms |
| Tooltip in/out | 150 / 70ms |
| Accordion expand/collapse | 250 / 180ms |
| Toast open/close | 300 / 180ms |
| Tabs, toggle | 240ms |
| Reveal, digit, stack | 300ms |
| Stagger | 350ms |
| Reel | 500ms |
| Like pop, badge | 280ms, 260ms |
| Shake | 3px distance, 1.5px overshoot, 260ms |
| Learn-arrow shift | 3px |

`experience.css` L5 re-declares the base tokens with `--motion-scale:.97`. motion.css loads later, so **0.98 is effective**. Treat motion.css as the single source.

### 10.2 What exists and where
Provenance for all 24 Transitions.dev recipes is in `vendor/transitions-dev/` (MIT, `provenance.json`). The status table is in `docs/public-experience/motion-integration.md`.
- **Popups and menus:** `.ds-popup`, `.ds-menu` and `.ds-tooltip` use Base UI `data-starting-style` / `data-ending-style`: opacity, scale .97 and translateY -4px. `.w-search-popover` uses translateY(-6px) scale(.98) plus a width morph per panel. `.w-account-menu` uses a clip-path morph from the top-right corner (`inset(0 0 85% 78% round 20px)`).
- **Dialogs:** `.ds-dialog` (opacity + `scale` .97), `.ds-backdrop` (fade).
- **Tabs:** `.ds-tab-indicator` and `.ds-segmented-indicator` slide using Base UI CSS vars.
- **Controls:**
  - `.ds-checkbox` draws its stroke; `.ds-switch-thumb` travels.
  - `.w-icon-button:active` scales to .95; `.w-black-button:active` and `.w-search-submit:active` scale to .98.
  - `.w-save-heart:hover` scales to 1.08, and `[aria-pressed=true] svg` plays `t-like-pop`.
  - `.w-menu-symbol[data-open]` rotates 90°.
- **Content:**
  - `.t-content-reveal` / `Reveal` / `.ds-view-panel`: 6px rise with 1px blur, 300ms, once per mount.
  - `.w-hero-copy h1/p`: `t-text-reveal`, 8px rise, with p delayed 35ms.
  - `.w-card-photo img`: `w-photo-enter` (opacity .65→1, scale 1.015→1, 220ms).
  - `.w-photo-progress span`: slides.
  - Gallery hover brightness .95 over 180ms (property.css).
- **Data feedback:** `NumberPop` (`.t-digit` with 20ms per-digit stagger) is used in `Metric`. `.t-notification-badge` is used on the unread count. `MotionText` (`.t-text-swap`) is used on stay-request busy and ready labels. `SuccessCheck` appears after the inquiry ID returns. `SpinningCounter` is used in the specimen only.
- **Navigation:** `.dashboard-tools-nav` uses a Collapsible height transition. The header background and color transition over `--motion-normal`.
- **Toasts:** Sonner, with durations tuned through `--toast-*`.
- **Specimen-only:** `.t-resize`, `.t-stack`, `.t-avatar`, `.t-morph`, `.t-learn-arrow`, `SpinningCounter` (`MotionSamples` on `/dashboard/design-system`).

### 10.3 Motion rules (from `motion-integration.md` and code)
- Base UI owns mount, focus and dismissal. Motion never delays a native state change.
- Semantic values update immediately. Only `aria-hidden` duplicates animate (`MotionText`, `NumberPop`, `SpinningCounter`).
- No perpetual decorative animation. Skeletons pulse once (`animation: t-skeleton-pulse 1000ms ease-in-out 1`). Card images stay static until interaction.
- Motion never fabricates data (no fake reactions, counts or notifications).
- Reduced motion is handled at three layers:
  - styles.css `.furnish-ui *{transition:none;animation:none}` (global);
  - motion.css has an explicit list and forces content visible;
  - experience.css has `w-*` lists, and `Hero` does not mount the video.
- Prefer `transform`, `opacity`, `scale`, `translate` and `filter`. Documented exceptions that animate layout: `.t-resize` (width/height), `.w-search-popover` (width) and the accordion (height via Base UI var).

---

## 11. Copy and tone

- Brand is always lowercase **globe**, including in sentences ("globe connects people…") and in metadata.
- **Sentence case** for every heading, button and menu item ("Find your next monthly stay", "Log in or sign up", "View wishlist", "Add listing", "Open your dashboard").
- Plain and direct. Describe what the product does, not superlatives. Examples: "The future of monthly stays is direct", "Talk directly with the owner, agree on the details and keep your stay organized", footer "Room for your next chapter."
- Use domain nouns consistently:
  - "monthly stays" / "furnished homes";
  - "property owners" (public) / "Property owner" (role label);
  - "Traveler" (role label) and "travelers";
  - "stay requests", "inquiries & stays", "wishlist" (public) and "Saved" (dashboard).
- Metric detail lines state exactly what the number covers ("Up to 5 newest rentals", "Within recent listings", "Stored listing status"). Do not imply totals the query does not compute.
- Sample or demo content is labelled explicitly ("Sample banner", "These controls affect only this component workshop").
- Status text uses "…" (a single ellipsis character): "Opening your workspace…".
- Lists use no Oxford comma in marketing copy ("pricing, fees and included amenities").
- **Drift:** exclamation-mark toasts ("Profile updated!", "Listing updated successfully!", "Referral code generated!" in dashboard/profile, listing edit and referral). Title Case in error pages ("Try Again", "Go Home"). The Globe register is calm, so use "Profile updated" and "Try again".

---

## 12. Micro-interactions in the style of Amicro: where they fit without changing the look

**Source note:** the Amicro repository (`github.com/Subhan-code/Amicro--Micro-transitions-`) could not be fetched from this sandbox. The pattern list comes from the task brief and from `3f6a066:docs/architecture/motion.md`, which adapted it on the old UI. **Do not port that file's tokens** (`--dur-*`, `--ease-spring` with overshoot `1.56`, 600ms entrances). They conflict with Globe's 150/240/300ms and `--motion-ease`. Every addition below reuses Globe tokens and must be added to the motion.css reduced-motion block. Gate hover effects with `@media (hover:hover)`.

| Pattern | Where it fits | Reuse | Verdict |
|---|---|---|---|
| **Button press scale** | `.ds-button:active`, `.w-owner-link`, `.w-filter-trigger`, `.w-filter-pills button`, `.w-counter-row button`, `.w-filter-counter button`, `.w-property-reserve`, `.w-property-round-action`, `.w-account-card`, `.w-destinations > button` | Existing pattern: `.w-black-button:active{transform:scale(.98)}` / `.w-icon-button:active{scale(.95)}`. Use `scale: var(--motion-scale)` (.98) for text buttons and .95 only for ≤40px round icon buttons. Duration `--motion-fast`. | Add |
| **Chip pop** | Selection of `.w-filter-pills button[aria-pressed=true]`, `.w-segmented button`, `.w-date-flex button`, `.w-property-pill`, `.w-account-pill`, calendar day select | A keyframe in the shape of `t-like-pop` with a smaller amplitude (1 → .96 → 1.02 → 1) at `--motion-fast`–`--motion-normal` with `--motion-ease`. Only on state change (attribute selector), never on mount. | Add |
| **Reveal on scroll** | Home: `.w-showcase-header`, `.w-home-story > div`, `.w-story-features article` (stagger 35ms × index, the same step as the hero). Content pages: `.public-content-section`, `.public-content-grid > *`. Search: newly appended `.w-search-result` on "load more" only. Not property sections (long page, avoid motion fatigue) and not dashboards. | `t-content-reveal` keyframe (6px rise, 1px blur, `--reveal-dur` 300ms) driven by a single shared IntersectionObserver that sets a `data-revealed` attribute. Content must be visible without JS (initial hidden state only after hydration) and under reduced motion. | Add |
| **Word reveal** | `.w-hero-copy h1` only; optionally `.public-content-header h1` | Same `t-text-reveal` keyframe (8px, `--stagger-dur` 350ms) split per word with a 35ms step. Keep the accessible full string (`sr-only` text + `aria-hidden` word spans, as `MotionText` does). Replaces, not stacks on, the current block-level h1 reveal. | Optional |
| **Shimmer skeleton** | Replace off-system loaders: `app/search/page.tsx` (`h-72 rounded-2xl bg-slate-200 animate-pulse`), `components/featured-listings.tsx` (`public-rental-image animate-pulse`), the `loading.tsx` routes, and `Loader2 animate-spin` in 4 files | Use `t-skeleton` with `#f4f4f4` (the photo placeholder color). Card skeletons must match the real card: square 12px photo plus 2 text bars. A gradient sweep is allowed only if it stays **finite** (one or two iterations). Perpetual shimmer breaks the documented rule; it needs owner sign-off. | Add (finite) |
| **Scroll progress** | Legal long-form pages: `app/terms`, `app/privacy`, `app/cookies`, `app/legal` (`.w-legal-document`), and long guides (`app/guides/*`) | A 2px `#242424` bar under `.w-header` (top 72px, z above content, below popovers at z 110), driven by `transform: scaleX()` on scroll with no transition. Under reduced motion keep the bar but drop smoothing. | Add |
| **Typing dots** | `app/dashboard/messages/page.tsx` conversation pane | Three 4px `#888` dots inside a `.ds-message-row` style bubble, opacity pulse at `--motion-normal`. **Blocked:** Convex has no typing/presence field (no `typing` matches in `convex/*.ts`). The no-fake-data rule means it ships only with real presence. | Defer |
| **Magnetic hover** | Nothing in Globe has a hero CTA. The only plausible candidate is `.w-owner-story-link` on the black story section. | ≤3px pull, `--motion-normal`, hover:hover only | Not recommended. It changes the restrained feel. |
| **Tilt cards** | — | Globe cards are flat and borderless, and tilt would visibly change them. The equivalent in Globe's vocabulary is a photo zoom on hover: `.w-card-photo:hover img{scale:1.02}` at `--motion-normal`, which echoes `w-photo-enter`'s 1.015. | Replace with photo zoom |
| Link underline grow (extra) | `.w-footer-main a`, `.w-card-copy h3 a` (currently instant underline), `.w-property-fact-line a` | `text-decoration-thickness` / background-size at `--motion-fast` | Optional |
| Number pop / badge (already present) | Extend `NumberPop` to the public search result count ("N rentals") and the dashboard nav counts (`.dashboard-nav-link small`) | `NumberPop`, `.t-notification-badge` | Add |

---

## 13. Inconsistencies and drift (fix list)

**Must fix (functional or accessibility)**
1. **Focus ring removed on all inputs.** `experience.css` L55: `.furnish-ui input:focus, …:focus-visible, textarea…{outline:none;box-shadow:none;border-color:transparent}` has specificity (0,2,1). That beats `.ds-input:focus` (0,2,0) and the `:where()` focus-visible outline in styles.css, so dashboard `ds-input` fields lose both the focus indicator and their `#8a8a8a` border on focus. This fails WCAG 2.4.7. Scope the rule to the public search popover (`.w-destination-input`, `.w-price-fields`), or restore the ring with `:focus-within` on the container. Found by source reading; **Unverified** in a browser.
2. **Map markers use the old navy.** `components/leaflet-map-inner.tsx` L218 has an inline `#0f2044` / active `#1e40af` price pill. L238 has a `#1e40af` radius circle, and L207-208 use `#b45309` / `#f59e0b`. Restyle the pins to Globe: white pill, `#222` text, `0 1px 5px #0002`, black when selected (matching `.w-search-result[data-selected]`).
3. **Onboarding font.** `components/onboardingwizard.module.css` L8 uses `var(--font-instrument-sans)`, which is never defined, so the declaration is invalid and the page probably falls back to the inherited system font. **Unverified.** Use `'Instrument Sans'`.

**Visual drift**
4. **Legacy navy in 14 files:** `app/accessibility`, `app/error.tsx`, `app/not-found.tsx`, `app/landlords/[id]`, `app/terms` (`border-[#1e3a8a]` on the intro), `app/guides/moving`, `app/cookies`, `app/affiliates/affiliate-form.tsx`, `app/privacy`, `app/listings/[id]/error.tsx`, `app/dashboard/profile`, `app/dashboard/error.tsx`, `components/how-it-works.tsx`. `components/ui-system/styles.css` L943-947 contains compatibility overrides that only neutralize `text-[#0f2044]` / `bg-[#0f2044]` inside `.dashboard-main`.
5. **Tailwind `slate-*` in 85 files.** It is only partly neutralized by `:where()` remaps: `public.css` L810-815 and `styles.css` L931-935 map `text-slate-500…900` only. `bg-slate-*` / `border-slate-*` and the other palettes (`red-700`×28, `amber-*`, `emerald-*`, `blue-*`) are not remapped. Use `Status` tones or `ds-*` / `w-*` colors instead.
6. **Dashboard pages bypass the primitives.** 23 of 32 `app/dashboard/**/page.tsx` files use neither `PageHeader` nor `.ds-page`. The worst have 12–26 slate classes each: `admin/listings`, `admin/reports`, `messages`, `landlord/billing`, `landlord/requests`, `landlord/listings/[id]/edit`, `landlord/listings/new`, `tenant/saved`. They still render inside the shell, but headers, tables and cards are legacy Tailwind (`rounded-xl border border-slate-200`, `text-2xl font-bold`). Port them to `PageHeader`, `Widget`, `.ds-table` and `Empty`.
7. **Two icon libraries:** lucide in 44 files (section 6).
8. **`font-bold` (700)** appears 106 times. Globe's scale tops out at 650 in dashboards and 600 on public pages.
9. **Hardcoded grey sprawl.** Muted text uses `#777` / `#888` / `#858585` / `#7a7a7a` / `#999` and hairlines use `#eee` / `#eeeeef` / `#e9e9e9` / `#e8e8e8` / `#ececec` / `#ebebeb`, with no variables. When adding CSS, use `#777` for muted text and `#eee` for public hairlines (most frequent), and `--ds-muted` / `--ds-line` in dashboards. A token pass could introduce `--w-ink:#242424`, `--w-muted:#777`, `--w-line:#eee`, `--w-fill:#f1f1f1` without changing any pixel.
10. **`!important` load:** property.css 32, account.css 28, experience.css 19, public.css 11, styles.css 7, motion.css 6. Most of it fights legacy markup classes. It is a symptom of item 6.
11. **Non-finite loaders:** `animate-pulse` in 5 files and `animate-spin` in 6 files contradict the finite-skeleton rule.
12. **Off-tone copy:** exclamation toasts and Title Case error buttons (section 11).

**Duplicates and dead code**
13. **Duplicate motion tokens:** `experience.css` L5 vs `motion.css` `:root` (`--motion-scale` .97 vs .98).
14. **Duplicate heart animation:** `w-heart-pop` (experience.css, `transform`) and `t-like-pop` (motion.css, `scale`) both target `.w-save-heart[aria-pressed=true] svg` with equal specificity. motion.css wins, so `w-heart-pop` is dead.
15. **Three dialog skins:** `.ds-dialog` (primitives `Modal`, grey header bar), `.ds-legacy-dialog` (`components/ui/dialog`, `#fafafb` header with negative margins), and per-use overrides `.w-auth-dialog` / `.w-filter-dialog` / `.w-personal-dialog`. Treat this as intended layering: public dialogs override to a white header, 24px radius and a 24px title. New public dialogs should copy `.w-filter-dialog`.
16. **Dead token / config files:** `generated-tokens.css` (v1), the `globals.css` navy HSL vars and body font, the `tailwind.config.ts` `navy` scale (now greys) and the `fade-up` / `fade-in` keyframes.
17. **Dead Radix shims** (section 7.2) and 13 unused `@radix-ui/*` dependencies.
18. **Dead legacy public components** (zero importers): `components/how-it-works.tsx`, `stats-bar.tsx`, `trust-section.tsx`, `search-bar.tsx`.
19. **Dead legacy CSS in public.css:** `.public-header`, `.public-hero`, `.public-footer`, `.public-how`, `.public-owner-cta` have no `className` matches in TSX. `.public-plan` had no exact className match either (**Unverified**; it may be composed).
20. **Old project name** in the localStorage key `furnishsearcher.dashboard.rail` (`app/dashboard/layout.tsx`). Cosmetic. Changing it resets users' rail state.
21. **Hero video** loads from an external host (`videos.pexels.com`). Consider self-hosting it beside the poster.

---

## 14. Checklist for any new screen

- [ ] Correct shell: `PublicFrame` / page-family layout for public pages, or a child of `app/dashboard/layout.tsx`.
- [ ] Public: Instrument Sans inherited (portals need it set explicitly), 48/24/20 gutters, pill controls, `.w-black-button` primary, borderless photo cards.
- [ ] Dashboard: `ds-page` > `PageHeader` > (`ViewTabs`) > `ds-metrics` / `Widget` / `ds-table`. 13px base, 8px controls, 12px panels.
- [ ] Phosphor icons only (fill for nav, regular for actions).
- [ ] No new hex outside the palettes above. No `slate-*` / `blue-*` / `[#…]` utilities for color.
- [ ] Empty, loading and error states use `Empty` / `AccountEmpty` / `t-skeleton`. Loaders are finite.
- [ ] Motion uses motion.css tokens, is added to the reduced-motion block and changes no data.
- [ ] Sentence case, lowercase "globe", no exclamation marks, and metric details that state their exact scope.
- [ ] Visible focus on every control (keyboard pass).
