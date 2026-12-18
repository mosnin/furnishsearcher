# Audit: public-discovery

## Map

PUBLIC DISCOVERY SUBSYSTEM (READ-ONLY AUDIT)

Global
- app/layout.tsx: root layout. Sets `export const dynamic = "force-dynamic"` for the whole app. Metadata says "300,000+ listings" and has no metadataBase. Renders no Navbar or Footer, so each page has to add its own.
- app/providers.tsx: ClerkProvider wrapped around a plain ConvexProvider (known auth issue, not re-reported).
- middleware.ts: only /dashboard and /onboarding are protected. /search, /listings/*, /landlords/* and /cities are public.
- lib/utils.ts: cn, formatPrice, formatDate, PROPERTY_TYPES, AMENITIES, BUDGET_OPTIONS.
- lib/cities.ts: TOP_CITIES (101 hardcoded cities with lat/lng, 35 states), STATES, searchCities. This is the only source of map coordinates in the app.

Home (app/page.tsx, a server component)
- Renders Navbar, Hero (which contains SearchBar), StatsBar, HowItWorks, FeaturedListings, TrustSection, TopCities and Footer.
- Hero, StatsBar, HowItWorks and TrustSection are static server components full of hardcoded marketing claims.
- SearchBar (client) autocompletes from TOP_CITIES and pushes /search?location=&date=&budget=. It never sends city or state.
- FeaturedListings (client) calls useQuery(api.listings.getFeatured), which collects every active listing and returns 6 at random. The `featured` flag is ignored. Cards render with ListingCard.
- TopCities (client) filters and sorts TOP_CITIES and links to /search?location=&city=&state=.

Search (app/search/page.tsx, a client page in Suspense)
- Reads URL params location, city, state, budget and date. Only city, state and budget feed the query; date and free-text location are ignored.
- Calls api.users.getByClerkId({clerkId}), api.listings.search({city, state, maxPrice, bedrooms, propertyType, petFriendly}) and useMutation(api.savedSearches.save).
- Filter, sort, view and page state live in React state, not the URL. nuqs is installed but unused.
- Filtering of multiple property types and utilitiesIncluded, plus all sorting, happens on the client. Pagination is client-side and applies to list view only; split and map views render every result.
- Map pins: each listing gets the TOP_CITIES centroid of its city plus a fake jitter. Listings in other cities are dropped from the map.
- Uses its own SearchListingCard (raw <img>, heart button that only holds local state) instead of the shared ListingCard.
- Has a custom header instead of Navbar, and no Footer.

Map
- components/leaflet-map.tsx: next/dynamic wrapper with ssr:false.
- components/leaflet-map-inner.tsx: react-leaflet with OSM tiles, DivIcon price pins and a BoundsFitter that only fits once. Popup is a conditional child of Marker.
- components/map-view.tsx: a fake SVG map that is dead code. Only its MapListing type is imported.

Listing detail
- app/listings/[id]/page.tsx is a client page.
- Calls listings.getById({id}), which returns the listing plus the full landlord document.
- Also calls users.getByClerkId, saved.isSaved, saved.save, saved.unsave, listings.incrementViews (once per mount), listings.getFeatured (used for "Similar listings"), availability.getByListing, reviews.getByListing and reviews.getAverageRating (which is per landlord).
- Child components:
  - PhotoGallery: grid plus lightbox.
  - ContactModal: calls users.getByClerkId and messages.sendMessage({senderId, receiverId, listingId, content}).
  - ReviewForm: calls reviews.canReview and reviews.create.
  - Also uses LandlordBadges, AvailabilityCalendar (read-only), ListingCard, StarRating and ReviewCard.
- loading.tsx and error.tsx exist. There is no generateMetadata, and there are no Navbar, Footer, map or address.

Landlord profile
- app/landlords/[id]/page.tsx is a client page.
- Calls users.getById({id}), which returns the full user document, plus listings.getByLandlord (all statuses), reviews.getByLandlord and reviews.getAverageRating.

Cities
- app/cities/page.tsx is a server page using an off-brand #1e3a8a and amber palette. It embeds TopCities and has no Navbar or Footer.

Dead or unused in scope
- components/listing-filters.tsx (never imported)
- components/save-search-button.tsx (never imported; the search page has its own inline dialog)
- components/map-view.tsx (only its type is imported)

Convex functions touched by this scope (all exist and are called with matching args; no missing-function calls found)
- listings: search, getById, getFeatured, getByLandlord, incrementViews
- users: getByClerkId, getById
- saved: isSaved, save, unsave
- savedSearches: save
- availability: getByListing
- reviews: getByListing, getByLandlord, getAverageRating, canReview, create
- messages: sendMessage

## Findings

- **[critical/bug]** `components/search-bar.tsx:202` The hero search never filters results. handleSearch only sets `location`, `date` and `budget`, but app/search/page.tsx (lines 43-44, 73-80) builds the Convex query from `city` and `state` only; `location` is used just for the header label. Searching 'Austin, TX' from the homepage returns every active listing in the country, headed '<N> furnished monthly rentals near Austin, TX'. The listing breadcrumb (app/listings/[id]/page.tsx:255) and the 'See all in {city}' link (line 499) link with `location` only, so they have the same bug.
  - Fix: Resolve location to city and state in one shared helper, used by both SearchBar and the search page, and always emit city and state params. Better: send free text to a server-side search (Convex searchIndex over title, description, city and tags) so any location or intent query actually filters.
- **[critical/security]** `convex/listings.ts:205` getById is a public query that returns `{...listing, landlord}` with the whole landlord users document: email, phone, clerkId, petInfo, referralCode and so on. Any anonymous visitor to a listing page receives the host's PII over the Convex websocket. It also returns the listing's full street `address` and serves listings in pending, rejected or inactive status.
  - Fix: Project the landlord down to public fields (name/displayName, avatar, createdAt, verified flags), as users.getPublicProfile already does. Return null unless status is 'active' or the caller is the owner or an admin. Omit or coarsen `address` until an inquiry or booking is accepted.
- **[critical/security]** `app/landlords/[id]/page.tsx:42` The landlord profile page calls api.users.getById, which (convex/users.ts:74-79) returns the full user document with no auth check. Anyone can enumerate /landlords/<userId> and read email, phone, clerkId and so on for any user, tenants included.
  - Fix: Switch to api.users.getPublicProfile. Lock down or delete users.getById (make it admin-only or internal). Return 404 when role !== 'landlord'.
- **[high/security]** `convex/listings.ts:259` getByLandlord is public and returns listings of every status (pending, rejected, inactive) with full address. The landlord profile page shows 'Total Listings' from this unfiltered count (app/landlords/[id]/page.tsx:88), so unpublished and rejected listings are counted publicly.
  - Fix: Add a public variant that filters status === 'active' with an index (by_landlord_status) and keep the all-status version owner/admin-only. Base totalListings on active listings.
- **[high/security]** `convex/reviews.ts:4` reviews.create trusts the client-supplied landlordId and never checks that listing.landlordId === args.landlordId. A tenant can attach a 1-star review to any landlord ID through any listing. There is also no requirement of a prior conversation or stay (any tenant can review any listing), and no server-side length limit on the comment (the client caps it at 500).
  - Fix: Derive landlordId from ctx.db.get(listingId) server-side. Require an existing conversation, or better an accepted booking, between reviewer and listing. Validate comment length and trim server-side.
- **[high/perf]** `app/listings/[id]/page.tsx:133` incrementViews runs on every detail-page mount and patches the listing document. listings.search and listings.getFeatured both `.collect()` every active listing, so every page view invalidates and re-runs every open search and featured subscription for every client, and re-pushes getById to everyone viewing that listing. The mutation is also unauthenticated (anyone can inflate counts) and counts the owner's own views.
  - Fix: Move view counting into a separate listingStats or listingViews table (or batch it through a scheduled aggregation, or Cloudflare Analytics Engine) so the listings document doesn't change on reads. Dedupe per session and skip the owner.
- **[high/perf]** `convex/listings.ts:220` listings.search does a full collect of every active listing and filters in memory (city by substring `includes`, state, price, beds, type, pets). The existing by_status_city index is unused, and nothing is paginated. The search page then sorts and paginates on the client and, in split and map views, renders every result (app/search/page.tsx:419 passes the unpaginated `listings`). This will not scale past a few thousand listings, and with the jitter loop it renders unbounded DOM and markers.
  - Fix: Use withIndex('by_status_city') or a searchIndex with filterFields (status, city, state, propertyType, petFriendly), plus .paginate() / usePaginatedQuery. Do sorting server-side with indexes on price and createdAt. Cap the result set in map and split views, or query by viewport bounds.
- **[high/bug]** `components/leaflet-map-inner.tsx:374` The map popup effectively never opens. The <Popup> is only mounted after a marker click sets selectedId, and react-leaflet only binds a Popup that is a Marker child; it opens on the *next* marker click. That next click toggles selection off (line 370), so the popup unmounts. Selecting a card in the list sets selectedId but never opens a popup either. The Popup's `remove` handler (line 378) also fires onSelectListing(null) when it unmounts during a switch to another marker, clearing the new selection.
  - Fix: Keep one Popup or a custom overlay controlled imperatively: hold marker refs and call markerRef.openPopup() in an effect when selectedId changes, then pan to the marker. Alternatively render a React card overlay outside Leaflet, like the old map-view.tsx did.
- **[high/bug]** `app/search/page.tsx:112` Map coordinates are invented. Listings have no lat/lng in the schema, so each pin is placed at the TOP_CITIES centroid plus a hash-based jitter of up to about 2 km. Any listing whose city isn't one of the 101 hardcoded cities is silently dropped from the map (`if (!cityData) return null`), so the list and map counts disagree. BoundsFitter (leaflet-map-inner.tsx:313-325) only fits once, so the map doesn't refit after filters change.
  - Fix: Add lat/lng (and optionally a geohash) to the listings schema, geocode at create and update time (for example via a Cloudflare Worker or Mapbox/Google geocoding), and show an approximate privacy circle. Refit bounds when the result-set key changes. Add a 'search this area' bounds query.
- **[high/bug]** `app/search/page.tsx:66` Filter state is initialized from URL params once (`useState(Number(budgetParam))`, `useState(locationParam)`). When handleSearch (line 159) router.pushes to the same /search route with new params, the component isn't remounted, so maxPrice and localSearch keep stale values and the new budget is ignored. Sort, filters, view and page are never written to the URL either, so refresh, back and share all lose state. nuqs is already a dependency and unused.
  - Fix: Use nuqs useQueryStates for location, city, state, budget, beds, types, pets, utilities, sort, view and page so the URL is the single source of truth.
- **[high/bug]** `lib/utils.ts:58` The '$5,000+/mo' budget option has value '9999'. The search page treats budget as maxPrice (search/page.tsx:66,76), so choosing '$5,000+' returns listings *under* $9,999 (including $800 studios) and hides anything above $9,999. 9999 isn't among the Max Monthly Rent <select> options (search/page.tsx:317), so the controlled select shows 'No limit' while a filter is actually applied.
  - Fix: Model budget as a min/max range (minPrice=5000, no max) and include the current value in the select options, or use a range slider.
- **[high/bug]** `components/search-bar.tsx:109` The move-in date options are hardcoded to 'May 2026' through 'October 2026'. As of Dec 2026 every concrete month is in the past. The chosen date is never used to filter: the search page only displays the raw slug (app/search/page.tsx:223 renders e.g. 'this-month' or '2026-05' verbatim).
  - Fix: Generate the next 12 months dynamically (date-fns), and filter by availableFrom <= moveIn plus the absence of overlapping availabilityBlocks. Render human labels.
- **[high/ux]** `app/listings/[id]/page.tsx:244` The listing detail page (and its loading and error states) renders no Navbar or Footer. app/landlords/[id]/page.tsx, app/cities/page.tsx and app/search/page.tsx have none either (search has a bespoke header). The root layout doesn't provide them, so users who land on a listing from a shared link have no site navigation, sign-in or account access.
  - Fix: Create a (public) route-group layout that renders Navbar and Footer once, and move home, search, listings, landlords and cities under it. Remove the per-page Navbar and Footer from app/page.tsx.
- **[high/ux]** `components/navbar.tsx:80` Signed-in users get no link to their dashboard, messages, saved listings or inbox. The only signed-in actions are 'List Your Property' and the Clerk UserButton. Combined with ContactModal's success copy ('view the conversation in your messages inbox', contact-modal.tsx:100-101, which has no link), a renter who just messaged a host has no way to find the conversation.
  - Fix: Add Dashboard, Messages (with an unread badge) and Saved links, or UserButton.MenuItems links, for signed-in users. Add a 'Go to messages' button on the contact success state that links to /dashboard/messages?c=<conversationId>.
- **[high/legal]** `components/stats-bar.tsx:361` The site makes fabricated factual claims that appear to be copied from FurnishedFinder's own marketing: '300,000+ Listings', 'From 240,000+ verified landlords', '#1 Ranked – Newsweek's Best Online Platform 2025' (stats-bar.tsx:361-374). The same claims recur elsewhere:
- hero.tsx:7,36 ('300,000+ listings', '#1 Furnished Rental Marketplace')
- trust-section.tsx:113-156,165-172 (invented testimonials from 'Sarah K.' and others, '1M+ renters', 'Every landlord is identity-verified', 'Average landlord response time under 4 hours', '240,000+ Landlords')
- footer.tsx:244,265-274 ('#1 marketplace', 'Newsweek Award')
- how-it-works.tsx:9
- app/cities/page.tsx:54,69 ('300k+', 'all 50 states', though STATES has 35)
- app/layout.tsx:14,26,34 metadata
- app/listings/[id]/page.tsx:486 ('Verified listing' on every listing)
- app/landlords/[id]/page.tsx:119 ('Typically responds within 24 hours' for every host)
This is false advertising and FTC endorsement-guide exposure. The 'FurnishFinder' brand is also confusingly similar to the competitor 'Furnished Finder'.
  - Fix: Replace with true, data-driven figures (live counts from Convex) or remove them. Delete the fabricated testimonials and awards. Only show 'Verified' and response-time badges when computed from real verification and message-latency data. Have counsel review the brand name.
- **[high/bug]** `app/listings/[id]/page.tsx:584` ContactModal and ReviewForm only mount when convexUser is truthy. A signed-in Clerk user without a synced Convex user (convexUser === null) or still loading clicks 'Contact Landlord', handleContactClick sets contactOpen=true, and nothing happens (no modal, no message). The save toggle (line 149) silently no-ops the same way. Signed-out save redirects to /sign-in without redirect_url (line 146), so context is lost.
  - Fix: Always mount ContactModal, which already handles convexUser === null, or show a toast or onboarding redirect when convexUser is null. Pass redirect_url on all auth redirects.
- **[medium/bug]** `convex/messages.ts:14` sendMessage doesn't stop a landlord from messaging their own listing. The detail page shows 'Contact Landlord' to the owner too (app/listings/[id]/page.tsx:443), and a self-send creates a conversation with tenantId === landlordId. There is also no server-side content length limit (the client caps it at 1000), no empty-content check, no check that the listing is active, and no rate limiting, so inquiry spam is possible.
  - Fix: Reject sender === receiver and require receiver === listing.landlordId on the first message. Trim content and enforce 1 to 2000 chars server-side. Require listing.status === 'active'. Add per-user rate limits (the convex-helpers rateLimiter, or Cloudflare). On the page, replace 'Contact' with 'Manage listing' for owners.
- **[medium/bug]** `app/listings/[id]/page.tsx:106` 'Similar Listings' uses getFeatured, which returns 6 random active listings from any city (convex/listings.ts:271-288), next to a 'See all in {city}' link. Listings in other cities are labeled similar, and the section is often empty or wrong. getFeatured also ignores the `featured` and `featuredUntil` fields entirely, while the homepage labels the section 'Just Listed' / 'Featured Rentals' / 'Hand-picked'.
  - Fix: Add listings.getSimilar({listingId}) using by_status_city with a price band and bedroom match, limit 3. Make getFeatured use the by_featured index (featured=true, featuredUntil > now) with a fallback to newest, and fix the homepage copy.
- **[medium/bug]** `app/listings/[id]/page.tsx:119` The listing Reviews header shows ratingStats from reviews.getAverageRating({landlordId}), which covers all of the landlord's listings, beside listingReviews, which covers only this listing. The header can read '12 reviews' while 'No reviews yet for this listing.' renders below. 'Write a Review' (line 526) appears without checking canReview, so users who already reviewed only find out in the modal.
  - Fix: Add reviews.getListingStats({listingId}) for the listing header and keep the landlord stats in the host card. Gate the button on canReview and on an eligibility check such as a completed stay.
- **[medium/security]** `convex/users.ts:97` updateProfile accepts `linkedinVerified: v.optional(v.boolean())` from the client, and the public landlord profile shows a 'Verified Landlord' badge from that field (app/landlords/[id]/page.tsx:127-131). Any user can self-verify.
  - Fix: Remove verification flags from user-writable args. Set them only from a trusted verification flow (an internal mutation called by an OAuth or ID-verification webhook).
- **[medium/perf]** `app/layout.tsx:6` `export const dynamic = "force-dynamic"` in the root layout forces every route to be server-rendered on every request, including fully static pages (legal, guides, cities, home marketing sections) that could be static or ISR and cached at the edge. That raises TTFB and hosting cost.
  - Fix: Remove the global force-dynamic. Fix the underlying build issue (a Convex URL needed at build time) by guarding client creation. Mark only the routes that need it as dynamic, and let marketing, legal and city pages be static or ISR.
- **[medium/perf]** `app/listings/[id]/page.tsx:1` The listing detail, search and landlord pages are fully 'use client' with no server data fetching or generateMetadata. Every listing has the same root <title> and OG tags, there is no JSON-LD, and crawlers get a skeleton. For a marketplace this kills SEO and social sharing, and inflates the client bundle (Clerk, Convex and all dialogs load before first paint).
  - Fix: Make page.tsx a server component that uses fetchQuery or preloadQuery from convex/nextjs, add generateMetadata (title, description, OG image = first photo) and JSON-LD (Accommodation/Offer), and hand off to client islands (gallery, contact, save) with usePreloadedQuery. Add sitemap.ts and robots.ts.
- **[medium/a11y]** `app/search/page.tsx:368` The Save Search dialog is a hand-rolled div with no role='dialog' or aria-modal, no Escape to close, no focus trap and no return of focus. The rest of the app uses the Radix Dialog.
  - Fix: Use components/ui/dialog (or the unused SaveSearchButton component, which already uses Dialog).
- **[medium/a11y]** `app/search/page.tsx:620` SearchListingCard is a clickable <div onClick> with no role, tabIndex or keyboard handler. The heart button (line 628) has no aria-label and only toggles local useState, so it never persists and resets on re-render. The search input (line 214) has no label or aria-label. The icon-only submit button (line 228) has no aria-label. The view toggle buttons (line 268) have no aria-pressed. The Filters button (line 236) has no aria-expanded.
  - Fix: Give the card proper semantics (Link wrapper, with selection on hover/focus), wire the heart to saved.save/unsave with sign-in gating and an aria-pressed label, and add aria-label, aria-pressed and aria-expanded where noted.
- **[medium/a11y]** `components/navbar.tsx:121` The closed mobile drawer is hidden only visually (max-h-0 opacity-0). Its links and buttons stay in the tab order and accessibility tree, so keyboard and screen-reader users tab through invisible links. The hamburger (line 110) has no aria-expanded or aria-controls. The fixed header also covers the '/#how-it-works' anchor target, because the section has no scroll-margin-top.
  - Fix: Add `hidden`/inert when closed (or conditionally render), aria-expanded={mobileOpen}, and scroll-mt-20 on anchor sections. Close the drawer on route change via usePathname.
- **[medium/a11y]** `components/photo-gallery.tsx:145` The lightbox's onKeyDown is on a div with tabIndex=-1 that is never focused, so Escape and the arrow keys don't work until the user clicks inside. There is no focus trap, no body scroll lock and no focus restore. On mobile, the 4-column by 420px grid renders tiny thumbnails, there is no swipe support, and the `aspect-video mx-16` image box leaves little room. Lightbox thumbnails use key={photo}, so duplicate URLs collide.
  - Fix: Use the Radix Dialog for the lightbox (it handles focus, escape and scroll lock) with a document-level key listener. Use a single-image swipe carousel under md. Key by index.
- **[medium/a11y]** `components/search-bar.tsx:223` The Location, Move-in Date and Monthly Budget <label>s have no htmlFor and aren't wrapping their controls, so the input and Select triggers have no accessible names. The autocomplete has no role='combobox', aria-expanded, aria-activedescendant or listbox/option roles. The hint 'New! Search near your workplace or hospital' (line 345) advertises a feature that doesn't exist.
  - Fix: Add ids and htmlFor or aria-labelledby, implement the ARIA combobox pattern (or the shadcn Command component), and remove or implement the hospital-proximity claim.
- **[medium/a11y]** `components/star-rating.tsx:391` Read-only stars are all aria-hidden. With showNumeric=false (ReviewCard line 286, landlord StatCard) screen readers get no rating at all. The interactive mode has no radiogroup or aria-checked semantics and no arrow-key support. In ReviewForm the 'Your Review' label is a <p> (review-form.tsx:159), so the textarea is unlabeled. In ContactModal the textarea has only a placeholder.
  - Fix: Add role='img' aria-label='Rated 4.5 out of 5' on the read-only wrapper. Use role='radiogroup' with role='radio' and aria-checked for interactive mode. Use <Label htmlFor> for textareas.
- **[medium/visual]** `components/leaflet-map-inner.tsx:274` Brand colors are inconsistent and bypass the --primary token:
- Map pins and popup use #1e3a8a / #1e40af (leaflet-map-inner.tsx:274,295,388,401) and map-view uses #1e3a8a.
- app/cities/page.tsx uses #1e3a8a with an amber-400 band.
- app/listings/[id]/error.tsx:23 and app/not-found.tsx use #1B2A6B.
- The landlord hero gradient uses #1a3a7a.
- Most other files hardcode #0f2044 / #1a3360 instead of bg-primary / hover:bg-primary/90.
- The listing detail page mixes token classes (text-foreground, text-muted-foreground) with slate-* hardcodes.
- listing-card.tsx:53 and photo-gallery.tsx:55 use `to-navy-200`, which isn't defined in tailwind.config (navy has 50, 100, 500-950), so the placeholder gradient silently breaks.
  - Fix: Use the hsl(var(--primary)) token everywhere (bg-primary, text-primary, ring-primary). Read the CSS variable for Leaflet inline HTML. Add navy-200 or switch to muted tokens. Restyle the cities page in the brand palette.
- **[medium/visual]** `app/search/page.tsx:617` There are two divergent listing-card implementations:
- SearchListingCard: rounded-2xl, ring, h-52 fixed image, raw <img>, a 'View Listing' button, duration-150, no lift.
- ListingCard (components/listing-card.tsx): rounded-xl, border, aspect-[4/3], next/image, whole-card link, duration-200 with hover:-translate-y-0.5.
FeaturedListings' skeleton (rounded-2xl, h-52) doesn't match the card it stands in for. Search shows heart and type badges; the home page shows neither. Hover motion durations vary across 150, 200 and 300ms in components/*.tsx (trust-section 300, how-it-works 300, search-bar 200, image zoom 300).
  - Fix: Consolidate on one ListingCard (with save heart, optional selected state and compact variant). Define motion tokens (for example duration-200 ease-out for hover and 300 for image zoom) in tailwind config and use them consistently, and match skeletons to card geometry.
- **[medium/ux]** `app/search/page.tsx:417` Split view is the default and uses a fixed `w-[52%]` list beside the map at every breakpoint, with height calc(100vh - 220px). On phones that means two unusable half-width columns, and the header wraps onto several lines on mobile so the 220px offset is wrong (double scrollbars, clipped map). The filter panel is an inline wrapping row with no mobile sheet.
  - Fix: Default to list view under lg, with a floating Map/List toggle. Use a CSS grid with lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] and h-[calc(100dvh-var(--header-h))]. Put filters in a bottom Sheet on mobile.
- **[medium/bug]** `app/search/page.tsx:176` Save Search drops state. It doesn't persist utilitiesIncluded, multi-select property types, the free-text location or the date. A search started from the hero (no city param, because of the hero-search bug) saves with no location at all, so email alerts match every new listing nationwide.
  - Fix: Save the full normalized query (all filters plus a location or geo bounds), ideally as a serialized query object so alerts and replays match exactly.
- **[low/ux]** `components/availability-calendar.tsx:148` In read-only mode (public listing) the day cells are still <button>s with hover styles, and past days aren't disabled (`disabled={isPast && editable}`). Month nav allows scrolling indefinitely into the past, and the nav icon buttons have no aria-label. On the public page the calendar is hidden entirely when there are no blocks, so renters never see an availability calendar for most listings. Range selection with an earlier second click sets selEnd = selStart (exclusive), which drops the originally clicked day (line 80-82).
  - Fix: Render read-only cells as non-interactive elements with aria-labels ('Dec 12, booked'). Clamp prev navigation to the current month in read-only mode, and always show the calendar from availableFrom. Fix the reverse-range end to selStart + 1 day.
- **[low/perf]** `components/leaflet-map-inner.tsx:360` Every render creates a new L.divIcon for every marker (no memoization), so each hover or selection change re-creates all icons and Leaflet replaces every marker DOM node. Default marker images are loaded from unpkg.com (lines 255-259), a third-party CDN in production. OSM's public tile server ({s}.tile.openstreetmap.org) disallows heavy commercial use under its tile usage policy, and the {s} subdomains are deprecated. iconAnchor is fixed at [24,16] regardless of label width, so pins are off-center for prices of five or more characters.
  - Fix: Memoize icons by (price, selected). Self-host the marker assets. Use a commercial or self-hosted tile provider (MapTiler, Stadia or Protomaps on Cloudflare R2). Center the anchor with CSS transform translate(-50%,-50%) in the icon HTML.
- **[low/bug]** `app/cities/page.tsx:7` The metadata title 'Browse Furnished Rentals by City | FurnishFinder' is combined with the root template '%s | FurnishFinder', producing '... | FurnishFinder | FurnishFinder'. The copy also promises 'Search by zip code or neighborhood' (line 108), which search doesn't support, and 'all 50 states' when STATES covers 35. Unescaped apostrophes in JSX (lines 105, 108) violate react/no-unescaped-entities. Separately, the package.json `lint` script uses `next lint`, which Next 16 removed, so linting is broken.
  - Fix: Use title: 'Browse Furnished Rentals by City'. Correct the claims. Escape the apostrophes. Switch the lint script to `eslint .` with eslint-config-next flat config.
- **[low/bug]** `app/listings/[id]/page.tsx:84` `id as Id<"listings">` is passed straight to getById. A malformed ID (e.g. /listings/abc) makes Convex throw an argument validation error, which the error boundary catches. Users see a generic 'unavailable' page with HTTP 200 instead of notFound()/404, and error.tsx ignores `reset` and `error`. The landlord page has the same pattern at line 43.
  - Fix: Validate the ID (ctx.db.normalizeId in a query that takes v.string()) and call notFound() from a server component.
- **[low/visual]** `app/listings/[id]/page.tsx:295` The price is rendered twice, at nearly equal prominence, in the left column (36px) and the sidebar (26px). The sidebar isn't sticky on mobile and there's no mobile bottom CTA bar, so on phones 'Contact Landlord' sits below the whole description, amenities and calendar. The sidebar card says 'Property Owner' for every host.
  - Fix: Remove the duplicate left-column price on lg and add a fixed bottom bar under lg with price and Contact/Request to book.
- **[low/perf]** `components/top-cities.tsx:1` TopCities is a client component that ships the whole 101-city dataset and filtering logic to the browser, on the homepage and on /cities. The links themselves are static. The 'Show all' >100 branch is unreachable dead code (101 cities, but the slice is 100; one city is hidden until clicked).
  - Fix: Render the city grid on the server and isolate the filter box as a small client island, or use a static per-state /cities/[state] page structure (which is also better for SEO). Remove the off-by-one slice.
- **[low/bug]** `components/listing-filters.tsx:1` Dead code: components/listing-filters.tsx (a fuller filter UI with min price and Switches), components/save-search-button.tsx (a proper Radix dialog) and components/map-view.tsx (a fake map with non-functional zoom and fullscreen buttons) are never rendered. Meanwhile the search page duplicates their logic inline with worse accessibility. The search page also imports lucide `Map`, which shadows the global Map constructor in that module.
  - Fix: Either adopt ListingFilters and SaveSearchButton in the search page or delete them. Move the MapListing type into lib/types and delete map-view.tsx. Import the icon as MapIcon.
- **[low/ux]** `components/footer.tsx:210` The social links point to bare https://twitter.com, facebook.com, linkedin.com and instagram.com rather than brand accounts. 'FAQ' and 'Renter Resources' and 'Landlord Resources' all go to /resources. The copyright entity is 'FurnishFinder, Inc.', which should be verified against the real legal entity.
  - Fix: Use the real profile URLs or remove them. Add a real /faq. Confirm the legal entity name.

## Missing features

- Intent or natural-language search: free-text queries like 'rustic winter cabin in Arizona' aren't supported at all. There is no tags or categories schema, no Convex searchIndex, no query parsing (location, vibe, season, amenities) and no semantic or embedding search (vectorIndex).
- A real geo model: listings have no lat/lng, there is no geocoding, no draw or drag-to-search ('search this area'), no radius search, and no 'near my hospital or workplace' search with distance (a core FurnishedFinder feature for travel nurses).
- Date-aware availability search: the move-in date and length of stay are captured but not filtered. There are no move-in/move-out pickers and no exclusion of blocked or booked ranges.
- Filters FurnishedFinder and Airbnb have that this app lacks: min price or a price range slider, bathrooms, amenities multi-select, parking, furnished level, entire place vs private room, laundry, accessibility, instant book, verified host, min stay, utilities breakdown, lease length, and pets by type or size.
- Server-side sort and pagination (infinite scroll or cursor), a result count by area, and price-histogram filters.
- Persisting the search card favorite heart (currently only local state). Saved-list collections or wishlists and sharing.
- A listing location map and neighborhood info on the detail page (approximate circle, nearby hospitals and transit, walk score). Address reveal after booking acceptance.
- A structured booking request or inquiry on the detail page: move-in and move-out dates, number of occupants, pets, reason for stay and employer (travel nurse agency). FurnishedFinder's 'Booking Request' plus an Airbnb-style Request to Book / Instant Book, total price breakdown (rent, deposit, cleaning and utility fees) and a cancellation policy display.
- Host response rate and time computed from message data, host verification (ID, background check) and listing verification (FurnishedFinder's property verification). Superhost-style badges that are based on real data.
- Video tours and virtual walkthroughs on listings (Mux): no video field in the schema and no player on the detail page.
- Real-time messaging presence and typing (Ably) from the contact flow. Read receipts. Quick-reply templates.
- House rules, check-in instructions, a bed-configuration breakdown, square footage, floor and elevator, and a cleaning fee and deposit display.
- Photo captions, room-categorized photos, a mobile swipe gallery and a full-screen grid tour.
- Listing-level rating breakdown (cleanliness, accuracy, communication, location, value) and host responses to reviews. Reviews limited to verified stays.
- Report-listing and report-user flows from public pages (trust and safety).
- Recently viewed listings and personalized recommendations (useful later as agent context).
- SEO infrastructure: per-listing metadata and OG images, JSON-LD, sitemap.xml, robots.txt, static city and state landing pages (/cities/[state]/[city]) with real counts and server-rendered results.
- Map clustering for dense results and a synced list-map hover highlight with scroll-into-view.
- Currency, units and locale handling. Timezone-safe dates (UTC-normalized day keys) for availability.
- Empty-state recovery on search: suggested nearby cities, 'create a housing request' CTA and an alert-me CTA when there are zero results.
- A share-listing preview image and a copy-link fallback that works without HTTPS clipboard permission.
