# Audit: dashboards

## Map

Scope: tenant/landlord dashboards, onboarding, housing-request, referral, upload/verify components. Every file is "use client" (app/dashboard/layout.tsx line 1 makes the whole /dashboard tree client-rendered). There is no server prefetch and no role guard; middleware.ts only checks Clerk sign-in.

Shell
- app/dashboard/layout.tsx: sidebar plus mobile drawer. Calls users.getByClerkId. Picks tenant, landlord or admin nav from convexUser.role (defaults to tenant while loading). Renders MobileNav.
- components/dashboard/mobile-nav.tsx: bottom nav. Calls users.getByClerkId and messages.getConversations for the unread badge.
- app/dashboard/page.tsx: redirects by role (users.getByClerkId).
- app/dashboard/error.tsx: error boundary.
- loading.tsx exists only for messages, profile and landlord/analytics.

Tenant pages
- app/dashboard/tenant/page.tsx calls users.getByClerkId, saved.getSaved, messages.getConversations, listings.getFeatured, savedSearches.getByUser, savedSearches.remove, housingRequests.getByUser and housingRequests.close.
- tenant/saved/page.tsx calls saved.getSaved and saved.unsave.
- tenant/searches/page.tsx calls savedSearches.getByUser, toggleEmailAlerts and remove.

Shared pages
- app/dashboard/messages/page.tsx calls messages.getConversations, getMessages(conversationId string rebuilt on the client), sendMessage and markRead. It reads only the ?conv= param.
- app/dashboard/profile/page.tsx calls users.getByClerkId, users.updateProfile, reviews.getByLandlord (landlords only), savedSearches.getByUser/remove and housingRequests.getByUser/close.

Landlord pages
- landlord/page.tsx calls listings.getByLandlord, messages.getConversations, listings.publish and listings.unpublish.
- landlord/listings/page.tsx calls getByLandlord, publish, unpublish and deleteListing, plus FeatureListingButton (billing).
- listings/new/page.tsx is a 5-step wizard calling listings.create, with PhotoUpload calling files.generateUploadUrl and files.getUrl.
- listings/[id]/edit/page.tsx calls listings.getById and listings.update.
- listings/[id]/availability/page.tsx calls listings.getById, availability.getByListing, addBlock and removeBlock (components/availability-calendar.tsx).
- landlord/requests/page.tsx calls housingRequests.getOpen (read-only, no contact action).
- landlord/analytics/page.tsx calls analytics.getListingStats and getListingPerformance, with statically imported recharts.
- landlord/billing/page.tsx calls payments.getActiveSubscription and getPaymentsByUser (billing, not audited).

Other pages
- app/onboarding/page.tsx calls users.getOrCreate (the only place a Convex user row is created), users.updateRole (admin-only), referrals.applyReferralCode and emails.sendWelcomeEmail (public action).
- app/housing-request/page.tsx calls users.getByClerkId and housingRequests.create.
- app/referral/page.tsx calls referrals.getReferralStats and referrals.getOrCreateCode.

Components
- components/photo-upload.tsx: Convex storage upload using local preview, generateUploadUrl, POST, then getUrl. Used only by the listing new/edit pages.
- components/avatar-upload.tsx and components/phone-verify-dialog.tsx: unused anywhere. The phone dialog is a simulated flow.

All Convex functions called from this scope exist and the argument shapes match the validators.

Data flow: Clerk userId is passed to users.getByClerkId to get convexUser._id. That id is passed as an explicit argument (tenantId, userId, landlordId) to every query and mutation, and the server compares it with ctx.auth identity. So pages show empty data or fail whenever identity or the user row is missing.

## Findings

- **[critical/bug]** `app/onboarding/page.tsx:101` Choosing "I'm a Property Owner" calls api.users.updateRole. That mutation (convex/users.ts:49-71) throws "Admin access required" for anyone who is not an admin. Landlord onboarding therefore always fails with a toast, and no other UI lets a user become a landlord (the page itself says "You can always change this later").
  - Fix: Add a caller-bound mutation such as users.setOwnRole({role: 'tenant'|'landlord'}) that resolves the user from ctx.auth and refuses 'admin'. Or accept role in getOrCreate for first-time creation. Add role switching to profile settings.
- **[critical/security]** `convex/listings.ts:116` listings.publish lets the owning landlord set ANY status to 'active', including 'pending' and 'rejected', which bypasses admin moderation. The UI exposes this as a toggle on landlord/page.tsx:131-146,295-306 and landlord/listings/page.tsx:96-108,321-335 (anything not active shows 'Activate').
  - Fix: Allow publish only for inactive to active on listings that were previously approved (track approvedAt). Pending or rejected listings should require admin approveListing. Hide the toggle for pending/rejected and show a 'Pending review' or 'Rejected – edit and resubmit' state.
- **[high/security]** `convex/messages.ts:139` getConversations attaches the full user document of the other party (email, phone, clerkId, petInfo, referralCode and so on) to every conversation. Any tenant who messages a landlord, or the reverse, receives the other's private contact data. Related: users.getByClerkId (users.ts:39) and users.getById (users.ts:74) are public queries returning full user docs, and listings.getById (listings.ts:200) embeds the full landlord doc.
  - Fix: Project otherUser to a public shape (_id, displayName or name, avatar/profilePhoto, verification flags). Make getByClerkId resolve 'me' from ctx.auth with no client-supplied clerkId. Strip PII from getById and listings.getById.
- **[high/bug]** `app/dashboard/page.tsx:27` A Convex user row is only created in onboarding (getOrCreate). A user who signs in without completing onboarding (for example OAuth sign-in, or abandoning onboarding) has convexUser === null. Effects:
- This page sends them to /dashboard/tenant instead of /onboarding.
- Every child query is skipped, so tenant/page.tsx (212-234 skeletons), messages/page.tsx:262 (isLoading stays true), tenant/saved/page.tsx:43, tenant/searches/page.tsx:225 and the landlord pages show skeletons forever.
- profile/page.tsx:52 shows 'Profile not found'.
  - Fix: Redirect convexUser === null to /onboarding from the dashboard layout. Better, upsert the user server-side via a Clerk webhook (http.ts) or an ensureUser mutation in the layout. Treat null separately from undefined in every page.
- **[high/bug]** `app/dashboard/landlord/listings/[id]/edit/page.tsx:141` Dates drift on every edit. availableFrom is saved as new Date('YYYY-MM-DD').getTime() (line 230), which is UTC midnight. It is read back with local getFullYear/getMonth/getDate (141-158). In any US timezone the stored UTC midnight renders as the previous day, so each Save moves availableFrom one day earlier. The same UTC parse is in listings/new/page.tsx:213 and housing-request/page.tsx:102 (the move-in date shows a day early in the dashboards via formatDate).
  - Fix: Store dates as noon UTC or as a 'YYYY-MM-DD' string. Parse with Date.UTC(y,m-1,d) and format with timeZone:'UTC' consistently. Add a shared lib/dates helper.
- **[high/bug]** `app/dashboard/landlord/listings/[id]/edit/page.tsx:247` The loading guard `listing === undefined || !form` is also true when listing === null, because form is never set. The 'Listing not found' branch at line 272 is unreachable, and deleted or invalid listings show an infinite skeleton. A malformed id in the URL throws an argument validation error to the error boundary instead.
  - Fix: Check `listing === null` before the loading check. Validate the id shape before querying. Also render 'not authorized' when convexUser._id !== listing.landlordId (non-owners currently see the whole form and only fail on save).
- **[high/bug]** `app/dashboard/tenant/page.tsx:193` The 'Message' button links to /dashboard/messages?listing=…&landlord=…, but messages/page.tsx:183-185 only reads ?conv=. No code path starts a new conversation from the dashboard. The button just opens the inbox (and auto-selects some other conversation).
  - Fix: Make messages/page.tsx handle listing+landlord params: find the existing conversation, or show a compose pane that calls sendMessage. Better, add a messages.startConversation mutation that derives the landlord from the listing server-side.
- **[high/security]** `convex/messages.ts:59` sendMessage never checks that sender or receiver is the listing's landlord. If a tenant messages another tenant about any listing, senderIsLandlord is false, so the receiver is recorded as 'landlordId' and a bogus conversation is created. Any user can also message any user id. Content has no length limit and no empty check, and every message schedules an email with no throttling.
  - Fix: Require one participant to be listing.landlordId. Derive the receiver server-side for tenant-initiated threads. Cap content length and reject blank messages. Rate-limit or batch notification emails.
- **[high/bug]** `components/dashboard/mobile-nav.tsx:28` The 'Saved' href is /dashboard/tenant (or /dashboard/landlord), the same as 'Dashboard'. The two items share a React key (line 115, key={item.href}), which causes a duplicate-key warning. Both highlight at once, and tenants cannot reach /dashboard/tenant/saved from the mobile nav. Admins get a tenant 'Saved' link.
  - Fix: Use /dashboard/tenant/saved for tenants. Give landlords a 'Listings' item (/dashboard/landlord/listings) instead. Key by label.
- **[high/bug]** `app/dashboard/tenant/searches/page.tsx:29` Saved-search URLs use the params maxPrice, bedrooms, propertyType and petFriendly (also tenant/page.tsx:505-508). The profile tab uses 'budget' (profile/page.tsx:412). app/search/page.tsx:42-46 reads only location, city, state, budget and date. 'Run this search' therefore drops price, beds, type and pet filters.
  - Fix: Define one shared SearchParams serializer/parser in lib/ and use it in the search page, saved-search save, tenant dashboard, profile and searches pages.
- **[high/security]** `convex/emails.ts:40` sendWelcomeEmail is a public action that takes an arbitrary toEmail and toName (called from onboarding/page.tsx:118). Anyone can use it to send branded email to any address, which works as an open relay for spam or phishing.
  - Fix: Make it an internalAction scheduled from the user-creation mutation, using the authenticated user's stored email.
- **[high/security]** `convex/savedSearches.ts:121` Several queries used by these dashboards have no auth check:
- savedSearches.getByUser
- analytics.getListingStats (analytics.ts:54)
- analytics.getListingPerformance (analytics.ts:187)
Any client can read any user's saved searches or any landlord's private performance stats by passing ids. listings.getByLandlord (listings.ts:259) also returns pending, rejected and inactive listings publicly.
  - Fix: Resolve the caller from ctx.auth and enforce caller === userId/landlordId (or admin). Split public getByLandlord (active only) from owner getMyListings.
- **[high/bug]** `app/dashboard/landlord/analytics/page.tsx:62` 'Views Over Time' is fabricated: buildViewsTimeSeries spreads total views using sin() noise and weekly 'spikes'. The date range selector (274-284) only changes this fake series. Trend indicators are hardcoded 'up' (317, 333). Showing landlords invented data is a trust and legal risk.
  - Fix: Add a listingViews daily rollup table (listingId, day, count) incremented in incrementViews, and query it by range. Until then, remove the chart or label it plainly. Drop the hardcoded trends.
- **[high/missing-feature]** `app/dashboard/landlord/requests/page.tsx:85` The only action on a tenant housing request is 'List a Property' (links to /listings/new). Landlords cannot contact the requester, yet housing-request/page.tsx:130-132 tells tenants 'Landlords … will reach out when they have a match'. The feature is a dead end on both sides.
  - Fix: Add a 'Respond / Send listing' action that opens a conversation with the requester about one of the landlord's listings (messages need a listingId, or make it optional for request-based threads). Filter requests to the landlord's cities.
- **[high/bug]** `app/dashboard/messages/page.tsx:216` Two problems with read state:
- markRead runs only when convIdString changes. Messages that arrive while a thread is open stay unread, so the conversation flag and the mobile unread badge never clear until you switch threads.
- The auto-select effect (222-226) picks conversations[0] on every load, including mobile where the thread is hidden (mobileShowThread=false). The top conversation is marked read without the user opening it.
  - Fix: Re-run markRead when messages.length changes and the thread is visible. Only auto-select on md+ viewports, or set mobileShowThread when ?conv is provided.
- **[medium/bug]** `app/dashboard/profile/page.tsx:131` Several profile controls are non-functional:
- Avatar upload only sets a blob preview and toasts 'Upload coming soon'. It never persists, and the blob URL is never revoked.
- The 'Verify' phone button (218) has no handler.
- The LinkedIn 'Verify' button (278) has no handler, and its links are href="#" (269, 271).
- The pet photo dropzone (321-325) is not interactive.
Working components exist but are unused: components/avatar-upload.tsx, components/photo-upload.tsx, components/phone-verify-dialog.tsx.
  - Fix: Use AvatarUpload with updateProfile({profilePhoto}), PhotoUpload for petPhoto, and a real phone verification (Clerk phone verification or Twilio Verify) that sets phoneVerified server-side. Remove LinkedIn until implemented.
- **[medium/security]** `components/phone-verify-dialog.tsx:109` The verification is simulated: any 6 digits pass after a 3s sleep, 'success' is shown even when the update fails, and phoneVerified is never set (updateProfile has no such arg, lines 120-124). Wiring this in as-is would let users claim verification.
  - Fix: Back it with a server action calling a real OTP provider. Set phoneVerified only in an internal mutation after the provider confirms the code.
- **[medium/bug]** `app/referral/page.tsx:53` Problems with the referral flow:
- The referral link /sign-up?ref=CODE is never consumed: no sign-up or onboarding code reads ?ref, so attribution needs manual code entry.
- The 'Recent Referrals' list (257-279) includes the referrer's own 'code_created' row as 'Pending'.
- The hero promises 'you both get 1 month of Pro free' (121), which conflicts with the terms (299) and is not implemented.
- referrals.applyReferralCode (convex/referrals.ts:49) is unauthenticated and accepts an arbitrary newUserId.
  - Fix: Persist ?ref in a cookie or localStorage on sign-up and prefill onboarding. Exclude code_created rows from the list. Bind applyReferralCode to ctx.auth. Align the copy with the actual reward logic.
- **[medium/security]** `app/dashboard/landlord/listings/new/page.tsx:193` No role gating: any signed-in tenant can open /dashboard/landlord/* and create listings (listings.create only checks caller._id === landlordId and never checks role). The layout only swaps nav items, and other landlord pages are equally unguarded.
  - Fix: Add a role guard in app/dashboard/landlord/layout.tsx (redirect non-landlords to onboarding or role upgrade). Enforce role === 'landlord' || 'admin' in listings.create.
- **[medium/security]** `convex/listings.ts:68` listings.update keeps an approved listing 'active' after any edit. A landlord can get a listing approved and then swap the title, description, photos or price with no re-review.
  - Fix: Set status back to 'pending' when material fields change on an active listing (or queue a diff for moderation).
- **[medium/bug]** `app/dashboard/landlord/listings/page.tsx:14` The ManagedListing status type and StatusBadge omit 'rejected' (also landlord/page.tsx:13, 87-98). Rejected listings get an undefined badge variant and appear only under 'All' with no tab. No rejection reason is shown, and the toggle offers 'Activate'.
  - Fix: Add 'rejected' to the types, tabs and badge map. Store and display rejectionReason. Replace the toggle with 'Edit & resubmit' for rejected listings.
- **[medium/perf]** `convex/listings.ts:192` deleteListing scans the whole savedListings table with .filter (no by_listing index). It also leaves orphaned conversations, messages, availabilityBlocks and reviews, which then render as 'Listing' with null data in inboxes and analytics.
  - Fix: Add a by_listing index on savedListings and cascade deletes (or soft-delete with status 'deleted'). Archive conversations instead of orphaning them.
- **[medium/perf]** `convex/analytics.ts:83` getListingStats (83) and getListingPerformance (208) each .collect() the entire savedListings table on every reactive render of the landlord analytics page. messages.getMessages (messages.ts:171-180) and markRead (235-244) collect all of a user's conversations on every call to check membership. getMessages returns every message in a thread with no pagination.
  - Fix: Index savedListings by listingId and query per listing, or keep a savedCount counter on listings. Store conversationId on the conversations row and look it up by index. Paginate messages with .paginate().
- **[medium/security]** `convex/files.ts:4` generateUploadUrl needs no authentication, so anyone can upload arbitrary files to Convex storage. PhotoUpload (components/photo-upload.tsx:49-101) only checks size, relying on the accept attribute. handleRemove (42-47) and replacements never delete the old storage object, so files are orphaned.
  - Fix: Require auth in generateUploadUrl. Validate content type and size in a post-upload mutation that stores the storageId (not a URL). Delete replaced or removed files. Resize and compress client-side before upload.
- **[medium/perf]** `app/dashboard/landlord/page.tsx:254` Raw <img> tags are used for user-uploaded photos up to 5 MB on the dashboards: landlord/page.tsx:254, landlord/listings/page.tsx:236, tenant/page.tsx:156, messages/page.tsx:85 and 351, profile/page.tsx:148, and photo-upload.tsx:114/171/234. Thumbnails are 96-160px and load full-size originals with no lazy loading or sizing. next.config already allows **.convex.cloud.
  - Fix: Use next/image with sizes, or at minimum loading="lazy" and decoding="async". Generate thumbnails at upload time.
- **[medium/perf]** `app/dashboard/landlord/analytics/page.tsx:11` recharts (about 100KB+ gzipped) is imported statically into a client page, and the dashboard layout (app/dashboard/layout.tsx:1) is 'use client'. The entire dashboard tree, including static headings and tip cards, ships as client JS with no server prefetch (preloadQuery).
  - Fix: next/dynamic the chart components with ssr:false and a skeleton. Make the layout a server component that wraps a small client nav. Use preloadQuery for first paint.
- **[medium/bug]** `app/dashboard/landlord/page.tsx:186` The 'Saved by Tenants' stat is hardcoded to '—' even though analytics.getListingStats returns savedCount. The tenant dashboard 'Active Stays' and 'Upcoming Move-ins' are hardcoded 0 (tenant/page.tsx:314-325) because no booking model exists.
  - Fix: Wire savedCount from getListingStats. Remove the stay stats until a bookings/stays table exists, or build it.
- **[medium/bug]** `app/dashboard/profile/page.tsx:346` For tenants the Reviews tab always shows 'Reviews you've written will appear here' and never queries them, although api.reviews.getByReviewer exists. 'Email Verified' is always shown regardless of Clerk verification status (215). 'My Public Profile' sends tenants to /landlords/[id] (90-96), which renders them as a landlord. Required asterisks have no validation.
  - Fix: Query reviews.getByReviewer for tenants. Read clerkUser.primaryEmailAddress.verification.status. Add a /profiles/[id] tenant page or hide the link for tenants. Validate required fields before save.
- **[medium/bug]** `app/dashboard/profile/page.tsx:425` The remove and close mutations use .then() with no catch (lines 425, 482), so failures cause unhandled promise rejections with no user feedback. They also run with no confirmation, the same as the tenant dashboard close (tenant/page.tsx:698-705).
  - Fix: Wrap them in try/catch with toast.error. Add an undo toast or a confirm dialog for destructive actions.
- **[medium/visual]** `app/dashboard/profile/page.tsx:64` The profile page wrapper is `max-w-4xl mx-auto` with no padding, so content touches the viewport edges on mobile and the top of the main area, unlike every other dashboard page (p-6). The same applies to profile/loading.tsx. The page also uses gray-*, blue-* and #1e3a8a with raw <input>/<select>/<button> instead of the slate palette and shadcn Input/Select/Button used elsewhere.
  - Fix: Use `p-6 max-w-4xl mx-auto` and replace raw controls with components/ui Input, Select, Textarea, Button and Tabs.
- **[medium/visual]** `app/dashboard/error.tsx:20` The error boundary shows raw error.message to users, which leaks server messages like 'Listing j57… not found' or 'Not authorized'. It uses min-h-screen inside the dashboard main (line 14), causing a double scroll, and off-token colors #1B2A6B/#15236a (line 25) that appear nowhere else.
  - Fix: Show a generic message plus digest. Use h-full and the primary Button variant (bg-primary).
- **[medium/visual]** `components/dashboard/mobile-nav.tsx:120` Brand color is hardcoded with five different hex values across this scope:
- #0f2044: layout, tenant, landlord, messages and more
- #1e3a8a: mobile-nav active state, profile, analytics, saved page
- #1a3360: hover
- #1B2A6B and #15236a: error.tsx
The mobile nav active color differs from the sidebar active color. A --primary token (221 64% 16% ≈ #0f2044) already exists in globals.css.
  - Fix: Replace hex literals with bg-primary, text-primary and hover:bg-primary/90. Standardize on slate-* neutrals.
- **[low/visual]** `app/onboarding/page.tsx:142` `bg-[#0f2044]/8` (142) uses an opacity step that is not in Tailwind v3's scale, and tailwind.config does not extend opacity, so no background is generated. `bg-current/10` (207) cannot alpha-modify currentColor in v3, so the selected icon tile has no tint. The terms and privacy links use <a> instead of next/link (298-304).
  - Fix: Use bg-primary/10, or arbitrary values like bg-[#0f2044]/[.08]. Use explicit bg-blue-50/bg-emerald-50 for the selected icon. Use Link.
- **[low/bug]** `app/dashboard/layout.tsx:127` Sidebar active matching uses startsWith, so on /dashboard/landlord/listings/new both 'My Listings' and 'Add Listing' are active. Role defaults to 'tenant' while convexUser loads (203), so landlords and admins see the tenant nav flash and then swap. The desktop sidebar has no unread message count, which only the mobile nav shows.
  - Fix: Use longest-prefix match. Render a nav skeleton while convexUser is undefined. Show the unread badge on the Messages item in the sidebar too.
- **[low/a11y]** `app/dashboard/layout.tsx:219` The mobile drawer is a plain <aside> with an overlay div. It has no role=dialog or aria-modal, no focus trap, no Escape-to-close, and no focus restoration. The overlay has no fade (it pops in while the drawer slides 300ms). Both the drawer and the mobile bottom nav are z-50, so the nav overlaps the drawer bottom.
  - Fix: Use the shadcn Sheet (Radix Dialog) for the drawer. Hide the bottom nav while it is open.
- **[low/a11y]** `app/dashboard/tenant/page.tsx:497` Saved-search chips are a <div onClick>, so they cannot be reached by keyboard or announced as links. Other unlabeled controls (title only, no aria-label):
- landlord/listings/page.tsx:306, 321-344 (availability, toggle, delete)
- landlord/page.tsx:295-306 (toggle)
- tenant/searches/page.tsx:138-151 (run, remove) and the Switch at 169-174
- referral/page.tsx:211-222 (copy)
- profile/page.tsx:425 and onboarding/page.tsx:261-266 ('✕')
- profile/page.tsx:142 (avatar button)
  - Fix: Render chips as <Link> with a separate remove button. Add aria-label to every icon-only control and Switch.
- **[low/a11y]** `app/dashboard/profile/page.tsx:500` The Field component renders <label> with no htmlFor and inputs with no id, so no form label is programmatically associated. The tab bar (100-115) lacks role=tablist, tab and aria-selected. In housing-request/page.tsx:329-347 the custom switch has no accessible name (Label has no htmlFor). The message textarea (messages/page.tsx:443) has only a placeholder.
  - Fix: Use shadcn Label with htmlFor/id, Radix Tabs, and the existing components/ui/switch with an id. Add aria-label to the textarea.
- **[low/motion]** `app/dashboard/layout.tsx:83` Transitions are inconsistent within the scope:
- duration-150 nav links (83)
- duration-300 ease-in-out drawer (230)
- duration-200 onboarding cards and housing switch
- duration-500 profile progress bar
- default 150ms transition-colors and transition-shadow elsewhere
No motion-reduce variants are used, and page or route transitions are absent.
  - Fix: Define motion tokens in tailwind.config (for example duration-fast 150, base 200, slow 300 with one ease curve). Apply them through shared components and add motion-reduce:transition-none.
- **[low/visual]** `app/dashboard/messages/loading.tsx:5` The loading skeleton uses h-screen and a fixed w-80 list. The real page uses h-full and is single-column on mobile (w-full md:w-80). The skeleton overflows the layout's main area (double scrollbar) and shows a desktop split on phones. It also uses gray-* while the page uses slate-*.
  - Fix: Mirror the page structure: h-full, w-full md:w-80, hidden md:flex thread pane, slate palette.
- **[low/ux]** `app/dashboard/landlord/listings/[id]/edit/page.tsx:578` To save one field (for example price), the landlord must click Next through all 5 steps, since Save appears only on step 5. Steps cannot be jumped to. Neither wizard persists drafts (refresh loses everything) or warns about unsaved changes. The new-listing wizard allows submitting with zero photos, and state is free text with only maxLength=2 (new/page.tsx:321-327).
  - Fix: Use a single-page tabbed editor with a sticky Save for edits. Autosave drafts (status 'draft'), add a beforeunload guard, require at least N photos, and use a state Select (lib/cities STATES).
- **[low/ux]** `components/photo-upload.tsx:225` The listing photo grid is 10 separate single-file pickers, with no multi-select, drag-drop, reordering or captions. The hover overlay ('Replace') only appears on mouse hover, not keyboard focus. The remove button is 20px, below the 24px minimum target size. avatar-upload.tsx's `size` prop only changes font size (line 22), while the circle stays fixed at h-24.
  - Fix: Use a multi-file dropzone with sortable thumbnails. Add group-focus-visible:opacity-100. Make remove targets at least 24px. Apply size to the avatar container.
- **[low/bug]** `app/housing-request/page.tsx:36` '$5,000+ / mo' is stored as maxBudget 9999, so dashboards show 'Up to $9,999/mo'. The min move-in date uses the UTC date (265), which blocks 'today' in US evenings. The city must come from a preset list, so smaller cities cannot be requested. The success screen (120-150) drops the Navbar and Footer. The page has no metadata because it is a client page with no layout.
  - Fix: Store an open-ended budget as undefined or a separate flag. Compute the local date string. Allow free-text city with autocomplete. Keep the chrome on the success screen. Add a layout.tsx with metadata.
- **[low/ux]** `app/dashboard/landlord/listings/page.tsx:293` The action row holds up to 6 buttons (View, Edit, Availability, Feature, Toggle, Delete) in a non-wrapping flex with shrink-0, so it overflows horizontally on narrow screens.
  - Fix: Add flex-wrap, or collapse secondary actions into a DropdownMenu ('More').
- **[low/bug]** `app/dashboard/landlord/listings/[id]/availability/page.tsx:82` Editing is limited to isOwner, although the server allows admins too. Block notes are supported by the API but not captured. Availability blocks are never considered by listings.search, so booked listings still appear for those dates.
  - Fix: Allow admins to edit, add a note input, and filter search by move-in date against availabilityBlocks.

## Missing features

- Booking and reservation flow: request to book, landlord accept/decline/pre-approve, special offers and custom pricing, a stays/bookings table, tenant 'Trips' and landlord 'Reservations' pages, and booking-driven calendar blocking. The dashboard's Active Stays/Upcoming Move-ins stats are placeholders.
- Rental application and tenant screening (FurnishFinder core): application form, background and credit check, employment or travel-nurse assignment verification, and a document upload vault.
- Lease agreements with e-signature and move-in/move-out checklists.
- Messaging features:
- Real-time typing indicators, presence and read receipts (the requested Ably integration)
- Photo/file attachments
- Saved quick-reply templates and scheduled messages
- Conversation search and archive
- Report/block user
- Contact-info masking until booking
- Starting a conversation from a listing or housing request inside the dashboard
- Notification center plus per-channel notification preferences (email, SMS, push), and rate-limited, digested message emails.
- Host calendar features: per-date or seasonal pricing, seasonal minimum stay, iCal import/export sync with Airbnb/VRBO/FurnishFinder, notes on blocks, and multi-listing calendar view.
- Listing richness:
- Video tours (the requested Mux integration)
- Tags and categories for intent search (e.g. 'rustic', 'winter', 'cabin')
- Geocoded lat/lng with address autocomplete
- Square footage and bed types
- House rules, check-in instructions
- Security deposit, cleaning and other fees
- Lease terms, utilities breakdown
- Nearby hospitals/employers for travel nurses
- Listing preview before submit
- Drafts/autosave, duplicate listing
- Photo reorder, captions and multi-upload
- Listing quality score
- Moderation transparency: rejection reason shown to the landlord, a resubmit flow, and re-review after material edits.
- Real host analytics: per-day view/save/inquiry time series, inquiry-to-booking conversion, response rate and time, occupancy, and earnings.
- Payouts, earnings, tax documents and rent collection (billing was out of scope for this audit).
- Two-way reviews (host reviews guest), post-stay review prompts, host responses to reviews, and a tenant 'reviews written' tab.
- Profile verification: real avatar and pet photo upload, SMS phone OTP, ID verification, LinkedIn/employment verification, and verified badges surfaced to the other party.
- Account settings: change role (tenant/landlord, or a dual-role host), email and password via Clerk, notification preferences, account deletion and data export (CCPA/GDPR).
- Wishlists: multiple named collections, notes, compare listings, recently viewed, price-drop alerts.
- Saved searches: an edit UI (updateSavedSearch exists but has no UI), alert frequency, and alerts that work for all filters.
- Housing requests: edit or extend a request, landlord matching/response, an auto-suggested listings feed for tenants, expiry, and a request-to-listing match score.
- Co-hosts / team members on a listing, and multi-property bulk actions.
- Referral attribution via the ?ref link, and reward fulfillment.
- Server-side user provisioning via a Clerk webhook, so dashboards never depend on completing onboarding.
- Agent-ready infrastructure (requested): typed server-side action layer or API routes for listings, messaging and bookings, an event/audit log, and Cloudflare edge caching/images for listing media.

## Resolution status (backend pass: messages and requests)

- getConversations full-user leak: fixed. messages.list returns publicUser plus a listing card plus an active booking summary.
- sendMessage bogus-landlord bug: fixed. The landlord is always derived from the listing.
- Landlords couldn't respond to housing requests: messages.startFromHousingRequest({requestId, listingId?, content}) now exists, for landlords only and only on open requests.
- Read state: messages.markRead({conversationId}) updates the per-side flag plus up to 200 messages. messages.unreadCount and notifications.unreadCount are new.
- The tenant dashboard "Message" button can now call messages.startConversation({listingId, content}). The frontend still has to wire it (and use ?conv=<conversationId>).
- Booking data for the "Active Stays"/"Upcoming" tiles: bookings.myTrips / hostReservations / hostPendingCount.
