# Audit: admin

## Map

Admin subsystem (all client components, "use client", no server components, no admin layout.tsx, no loading.tsx, relies on app/dashboard/error.tsx):
- app/dashboard/layout.tsx: shared dashboard shell; client-side redirect to /sign-in if not signed in; picks adminNav when convexUser.role === "admin" (falls back to tenant nav otherwise). Does NOT block non-admins from /dashboard/admin/*. middleware.ts only does auth.protect() for /dashboard(.*) with no role check.
- app/dashboard/page.tsx: redirects by role (admin -> /dashboard/admin) using users.getByClerkId.
- app/dashboard/admin/page.tsx (Overview): users.getByClerkId({clerkId}), listings.getAll({}), listings.approveListing({id}), listings.rejectListing({id}). Shows 4 stat cards (Total Messages hardcoded "—"), pending queue table with Approve/Reject, top-10 "All Listings Overview", and a duplicate "Platform Overview" stat row.
- app/dashboard/admin/listings/page.tsx: listings.getAll, listings.publish({id}) (used as "approve"), listings.deleteListing({id}); status tabs all/active/pending/inactive, delete confirm dialog, link to /listings/[id].
- app/dashboard/admin/users/page.tsx: users.getAll; role tabs; read-only table; link to /landlords/[id] for landlords. No mutations.
- app/dashboard/admin/reports/page.tsx: listings.getAll, analytics.getPlatformStats, users.getAll; hardcoded $0 revenue, platform stat tiles, last 10 listings. Not a user-reports/flags page.
Convex functions used: convex/listings.ts (getAll: admin check then full-table .collect(); approveListing/rejectListing: admin-only, schedule Resend emails + saved-search alerts; publish/unpublish/deleteListing: admin OR owning landlord), convex/users.ts (getByClerkId: no auth, returns full doc; getAll: admin check then full-table .collect(); updateRole: admin-only), convex/analytics.ts (getPlatformStats: public, collects all active listings). Schema (convex/schema.ts) has no reports/flags, waitlist, audit log, or user suspension/ban fields; listing status union includes "rejected" but no rejectionReason/reviewedBy/reviewedAt.

## Findings

- **[critical/security]** `convex/listings.ts:116` Moderation bypass: `publish` allows the owning landlord (not just admin) to set status to "active" from any state, including "pending" and "rejected". app/dashboard/landlord/listings/page.tsx:98-102 calls publishMutation for any non-active listing, so a landlord can self-approve a pending listing or re-activate one an admin rejected. Moderation queue is effectively optional.
  - Fix: In publish, if caller is not admin, only allow transition inactive->active for listings that were previously approved (e.g. track `approvedAt`), and reject when status is pending/rejected. Re-submission after edits should set status back to pending.
- **[critical/security]** `convex/users.ts:49` No admin bootstrap and broken role assignment: updateRole requires caller.role === "admin", but onboarding (app/onboarding/page.tsx:102) calls it for normal users choosing "landlord". That call always throws for non-admins, so landlord onboarding fails, and there is no code path that ever creates the first admin (getOrCreate hardcodes role "tenant"). Admin dashboard is unreachable without manual DB edits.
  - Fix: Split into a self-service `setOwnRole` mutation (tenant<->landlord only, identity-derived) and an admin-only `adminSetRole`. Bootstrap admins via an internal mutation / env allowlist (ADMIN_EMAILS) or Clerk publicMetadata role mirrored into Convex.
- **[high/security]** `app/dashboard/layout.tsx:184` No route-level admin gating. Any signed-in user can navigate to /dashboard/admin, /admin/listings, /admin/users, /admin/reports; role only selects the nav. Non-admins see the full admin UI shell with zero data (getAll returns [] silently), e.g. 'All caught up!' and '0 listings', instead of a 403/redirect. middleware.ts protects only authentication, not role.
  - Fix: Add app/dashboard/admin/layout.tsx that waits for convexUser and redirects/404s when role !== "admin" (and render a skeleton while undefined). Also enforce in middleware via Clerk session claims (publicMetadata.role) so admin pages are never served to non-admins.
- **[high/security]** `convex/users.ts:39` getByClerkId takes an arbitrary clerkId with no auth check and returns the full user document (email, phone, clerkId, petInfo, etc.). Same for users.getById (line 74), used by public app/landlords/[id]/page.tsx:42, and listings.getById (listings.ts:200) which embeds the full landlord doc. PII exposure to any client.
  - Fix: Replace getByClerkId with a `me` query that derives identity from ctx.auth; restrict getById to admins or return a projected public profile (reuse getPublicProfile) in listings.getById.
- **[high/security]** `convex/users.ts:4` getOrCreate trusts client-supplied clerkId and has no auth check: any caller can patch another user's name/email/avatar by passing their clerkId. Changing email redirects all transactional emails (listing approved/rejected, saved-search alerts) to the attacker.
  - Fix: Derive clerkId from ctx.auth.getUserIdentity().subject and ignore the arg; ideally sync via Clerk webhook (convex/http.ts) instead of client mutation.
- **[high/security]** `convex/users.ts:97` updateProfile accepts linkedinVerified (and profilePhoto) from the client, so any user can mark themselves verified. Admin has no tool to grant/revoke verification either.
  - Fix: Remove verification flags from updateProfile args; set them only from verified OAuth callbacks or an admin-only mutation with audit logging.
- **[high/bug]** `app/dashboard/admin/listings/page.tsx:58` Admin 'Approve' on the All Listings page calls listings.publish instead of listings.approveListing, so the landlord never receives the approval email and the action differs from the Overview page. There is also no Reject action on this page at all.
  - Fix: Use api.listings.approveListing for approvals and add a Reject action (api.listings.rejectListing) with a reason dialog.
- **[high/bug]** `app/dashboard/admin/listings/page.tsx:30` StatusFilter omits "rejected" (tabs: all/active/pending/inactive) though schema status union includes it (schema.ts:53). Rejected listings can only be found under All and render with the same gray badge as inactive (StatusBadge line 32-38). No way to re-review/restore a rejected listing.
  - Fix: Add a Rejected tab and a distinct red badge; add 'Restore to pending' / 'Approve' actions for rejected items.
- **[medium/ux]** `app/dashboard/admin/page.tsx:108` Reject fires immediately with no confirmation and no reason; rejectListing (convex/listings.ts:339) takes only {id} and the rejection email has no reason, so the landlord cannot fix the listing. No rejectionReason/reviewedBy/reviewedAt stored. Buttons also lack per-row pending/disabled state, allowing double submit (double emails).
  - Fix: Add a reject dialog with preset reasons + free text, extend rejectListing args with reason, persist reason/reviewer/timestamp, include it in the email, and disable row buttons while the mutation is in flight.
- **[medium/perf]** `convex/listings.ts:380` listings.getAll does an unbounded full-table .collect() and returns every listing doc (including descriptions, photos arrays) to three admin pages; sorted in memory. users.getAll (convex/users.ts:140) same for users. Admin Overview, Listings, and Reports each subscribe to the full table; Reports subscribes to both full tables plus getPlatformStats just to compute counts. Will hit Convex read limits and ship megabytes to the client as the marketplace grows.
  - Fix: Paginate with usePaginatedQuery + .withIndex("by_status") / an index on createdAt; add a dedicated adminStats query backed by counters (or aggregate component) and a `pendingQueue` query using by_status=pending; return projected fields only.
- **[medium/perf]** `convex/listings.ts:190` deleteListing scans the entire savedListings table with .filter() (no by_listing index) and leaves orphans: conversations, messages, reviews, availabilityBlocks, payments referencing the deleted listing are not cleaned up, which will break pages that do ctx.db.get(listingId) on those rows. Hard delete also destroys moderation evidence.
  - Fix: Add savedListings.by_listing index; prefer soft delete (status "removed", deletedAt, deletedBy) for admin removals; cascade or tombstone dependent records via a scheduled internal mutation.
- **[medium/bug]** `app/dashboard/admin/page.tsx:150` 'Total Messages' stat card is hardcoded to "—" (placeholder) and shows a skeleton while loading then a dash; no backing query exists. Reports page hardcodes 'Total Revenue' $0 (reports/page.tsx:54-58) despite payments/subscriptions tables existing.
  - Fix: Add admin-only stats query returning counts for users by role, conversations/messages, signups over time, payments/subscriptions totals; remove placeholders until real.
- **[medium/bug]** `app/dashboard/admin/reports/page.tsx:61` 'Active Listings' uses platformStats.totalListings while the 'Pending Review' tile uses the full admin listings list; and the stat card value passes "—" when loading while also showing a skeleton. More importantly, getPlatformStats is a public query (analytics.ts:100) also used for marketing; fine, but 'Active Landlords' only counts landlords with active listings, labeled ambiguously.
  - Fix: Derive all admin numbers from a single admin stats query; label 'Landlords with live listings' explicitly.
- **[medium/ux]** `app/dashboard/admin/users/page.tsx:45` Users page is read-only: no search by name/email, no role change (updateRole exists but is not wired), no suspend/ban, no verify, no view of a user's listings/conversations, and no link for tenants (Actions shows '—'). Name column falls back to user.name but shows no avatar or email-verified/phone-verified state.
  - Fix: Add search input, row actions menu (change role via updateRole with confirm, suspend, verify, view listings), and a user detail drawer/page.
- **[medium/ux]** `app/dashboard/admin/page.tsx:220` Pending review queue shows no photo thumbnail, no landlord name/email, no description, and no link to preview the listing, so the admin must approve blind. listing.photos is available but unused.
  - Fix: Add thumbnail (next/image), landlord info, 'Preview' link to /listings/[id] (getById must allow admins/owners to view non-active listings), and a review drawer showing photos, description, amenities.
- **[medium/visual]** `app/dashboard/admin/page.tsx:62` Hardcoded brand colors bypass CSS tokens: bg-[#0f2044]/10, text-[#0f2044] here and reports/page.tsx:47-48; while globals.css defines --primary (221 64% 16%) for the same navy. app/dashboard/error.tsx:22 uses a different navy #1B2A6B / #15236a. Status/role badges use raw Tailwind palette colors (purple/blue/emerald/amber) in users/page.tsx:24-29 and listings/page.tsx:32-38 while Overview uses shadcn Badge variants, so the same status renders differently across admin pages.
  - Fix: Use bg-primary/10 text-primary; create shared <StatusBadge> and <RoleBadge> components in components/admin with token-based variants; fix error.tsx navy.
- **[low/visual]** `app/dashboard/admin/page.tsx:197` Inconsistent table implementations: Overview uses raw <table> inside Card with custom th classes; Listings/Users use shadcn <Table> in a hand-rolled rounded-xl div; Reports uses a <ul>. Different empty-state styles (Card with icon vs dashed border div). Stat card shapes differ (rounded-full 12x12 icon on Overview vs rounded-lg 10x10 on Reports). 'Platform Overview' section duplicates the top stat cards (active count and pending count shown twice).
  - Fix: Extract AdminStatCard, AdminTable, EmptyState components; remove the duplicated Platform Overview section.
- **[low/a11y]** `app/dashboard/admin/users/page.tsx:79` Filter tabs are plain buttons with no role="tablist"/aria-selected (also listings/page.tsx:115). Icon-only action buttons rely on title only, no aria-label (listings/page.tsx:182-212, users/page.tsx:138-147). Link with target="_blank" (listings/page.tsx:189) lacks rel and new-tab indication.
  - Fix: Use shadcn Tabs or add role=tablist/tab + aria-selected; add aria-label to icon buttons; add rel="noopener noreferrer" and sr-only '(opens in new tab)'.
- **[low/motion]** `app/dashboard/admin/listings/page.tsx:119` Admin uses bare `transition-colors` (Tailwind default 150ms) while layout NavLink uses explicit duration-150 and mobile drawer duration-300 ease-in-out; no shared motion tokens. Row hover is hover:bg-slate-50 on Overview vs hover:bg-slate-50/50 on Listings/Users.
  - Fix: Define motion tokens (e.g. --ease-standard, duration-fast/normal) and use consistently; unify row hover style.
- **[low/bug]** `app/dashboard/admin/page.tsx:9` Local AdminListing type and `as AdminListing[]` cast duplicate generated Doc<"listings"> and hide type drift; imports placed after the type declaration (line 23); unused imports Users, CardHeader, CardTitle. convexUser query (line 84) is fetched only for isLoading and not used for gating.
  - Fix: Use Doc<"listings"> from the generated dataModel, remove casts and unused imports, and use convexUser for an explicit not-authorized state.
- **[low/ux]** `app/dashboard/admin/page.tsx:94` No error state: when getAll returns [] for a non-admin or an unauthenticated server identity, admin pages show 'All caught up!' / 'No listings found' / 'No users found', masking authorization failures. No loading.tsx for any admin route.
  - Fix: Have admin queries throw a typed ConvexError('FORBIDDEN') and render an explicit access-denied state; add loading.tsx for admin routes.

## Missing features

- Server-enforced admin role gate (admin layout + middleware claim check) and an admin bootstrap path (env allowlist or Clerk publicMetadata)
- Shared requireAdmin(ctx) helper in convex to replace copy-pasted identity/role checks
- User reports / flags system: reports table (target listing/user/message, reason, status, assignee), report-listing and report-user buttons on public pages, admin reports queue with resolve/dismiss actions (current 'Reports' page is only metrics)
- Listing moderation queue with photo preview, landlord info, diff of edits since last approval, reject reasons persisted and emailed, re-review on edit, bulk approve/reject
- User management: search, role change UI, suspend/ban/unban (schema lacks status/bannedAt), verification badge grant/revoke (ID, phone, LinkedIn), impersonate/view-as, view a user's listings/conversations/payments
- Waitlist management: no waitlist table or admin view (signups list, export CSV, invite/approve, counts by city/role)
- Audit log table (actor, action, target, before/after, timestamp) recorded on approve/reject/delete/role change/ban, with admin viewer
- Real platform metrics: signups over time, users by role, conversations/messages volume, inquiry-to-response rate, listings by city/status, revenue from payments/subscriptions, funnel charts
- Paginated, indexed admin queries (usePaginatedQuery) plus counters/aggregates instead of full-table scans
- Soft delete / unpublish-for-policy with reason instead of hard delete; cascade cleanup of conversations, reviews, availability blocks
- Review moderation (remove abusive reviews) and message moderation for reported conversations (FurnishedFinder/Airbnb trust and safety parity)
- Fraud/scam signals queue: duplicate photos, off-platform payment keywords in messages, new-account velocity
- Featured listing / subscription management for admins (grant, revoke, refund view) using payments and subscriptions tables
- Content management for platform settings (amenity/property-type/tag taxonomy for the planned tag search, announcement banners)
- Notifications to admins for new pending listings and new reports (email or in-app badge count in sidebar)

## Resolution status (backend pass: convex/admin.ts)

- convex/admin.ts: every function calls requireAdmin, and every mutation writes auditLog. New functions:
  - overview: counts capped at 500, plus a 30-day signups/listings series.
  - listUsers: paginated, with email/role search.
  - setUserRole: you can't change your own role.
  - suspendUser / unsuspendUser.
  - setVerification.
  - Reports: listReports and resolveReport, with the actions hide_review, deactivate_listing, suspend_user and none.
  - hideReview / unhideReview.
  - Waitlist: listWaitlist, inviteWaitlist and exportWaitlist.
  - Inbound: listInbound and markInboundHandled.
  - listAuditLog and listBookings.
- The reports table and the user-facing reports.create are done (deduped per reporter+target, rate limited).
- Listing moderation (approve/reject) lives in listings.ts. The admin UI pages still call the old listings.getAll/users.getAll and need rewiring in the frontend phase.
