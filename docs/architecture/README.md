# Architecture

Status: accepted, 2026-12-18. Scope: production hardening of an existing system (extend, not greenfield).

## System context

- **Web**: Next.js 16 App Router (React 19). Server components for marketing, legal and SEO surfaces; client components for interactive surfaces.
- **System of record**: Convex (documents, indexes, search indexes, scheduled functions, HTTP actions, file storage).
- **Identity**: Clerk. Convex validates Clerk-issued JWTs (`convex/auth.config.ts`, template `convex`). Roles live in Convex `users.role`, never in client state.
- **Realtime**: Convex reactive queries are the source of truth and the baseline realtime channel. Ably adds presence, typing indicators and low-latency fan-out; it is optional and gated on `ABLY_API_KEY`.
- **Video**: Mux direct uploads + Mux Player, gated on `MUX_TOKEN_ID` / `MUX_TOKEN_SECRET`.
- **Edge**: Cloudflare Turnstile (bot protection on public write forms), R2 (optional media origin), Cloudflare CDN/WAF in front of the app. App stays deployable on Vercel or Cloudflare Workers (OpenNext).
- **Email**: Resend (gated on `RESEND_API_KEY`).
- **Billing**: Creem (out of scope for this pass; see `docs/LAUNCH_CHECKLIST.md`).

Every external integration degrades gracefully: when its env vars are absent, the feature hides itself and the core marketplace keeps working.

## ADR-001: Modular monolith on Next.js + Convex

- **Decision**: keep one deployable web app and one Convex deployment. Domain modules in `convex/` are the bounded contexts: `users`, `listings`, `search`, `bookings`, `messages`, `reviews`, `availability`, `admin`, `waitlist`, `notifications`, `media`, `realtime`.
- **Why**: team size and traffic do not justify service boundaries. Convex already provides horizontal scaling of reads, transactional writes and a scheduler.
- **Re-architecture trigger**: sustained write contention on a single document class (e.g. listing view counters), or a need for SQL analytics. Mitigation path: move counters to sharded counter docs; stream to a warehouse via Convex streaming export.

## ADR-002: Authorization at the Convex layer

- All identity derives from `ctx.auth.getUserIdentity()`. No mutation accepts a `userId`/`landlordId` that grants authority; the caller is resolved server-side via `convex/lib/auth.ts` helpers (`requireUser`, `requireAdmin`, `requireListingOwner`).
- Admin bootstrap: emails in Convex env `ADMIN_EMAILS` are promoted to `admin` on first sync. Role changes are written to `auditLog`.
- Public queries return projected objects (no email, phone or internal fields).

## ADR-003: Intent-driven search

- **Taxonomy**: listings carry `tags: string[]` from a controlled vocabulary in `lib/taxonomy.ts` (style, setting, season, audience, amenity-derived). Hosts pick tags; system tags are derived from structured fields (pets, utilities, parking, property type).
- **Index**: each listing stores `searchText` (title, description, city, state name and abbreviation, tag labels and synonyms). Convex `searchIndex("search_text", { searchField: "searchText", filterFields: ["status", "state", "propertyType"] })`.
- **Intent parser** (`lib/intent.ts`, pure, shared by client and server): converts "rustic winter cabin in Arizona under $2k with 2 beds, pets ok" into `{ state: "AZ", tags: [style:rustic, season:winter], propertyType: "Cabin", maxPrice: 2000, bedrooms: 2, petFriendly: true, text: residual }`. Deterministic rules first; the interface (`parseIntent(query) -> SearchIntent`) allows an LLM parser to be swapped in later without changing callers.
- **Ranking**: Convex relevance for residual text, then tag-overlap score, then freshness. Filters are applied in the index where possible and in memory on a bounded candidate set (`take(200)`).

## ADR-004: Booking lifecycle (host to guest)

State machine in `convex/bookings.ts`:

```
requested --host accept--> accepted --guest confirm--> confirmed --start date--> active --end date--> completed
    |                          |                           |
    +--host decline--> declined +--expire 48h--> expired    +--cancel (either)--> cancelled
    +--guest withdraw--> withdrawn
host special offer: creates an `offered` booking that the guest can accept (-> confirmed)
```

- Conflict check against `availabilityBlocks` and confirmed/active bookings on every transition into `accepted`/`confirmed`.
- Confirming a booking writes a `booked` availability block; cancelling removes it.
- Scheduled functions move `confirmed -> active -> completed` and expire stale requests.
- Every transition posts a system message into the conversation and a `notifications` row.
- Two-way reviews: after `completed`, guest reviews the stay, host reviews the guest. Reviews are hidden until both are submitted or 14 days pass (blind reveal).
- Payment capture is out of scope; the `accepted -> confirmed` edge is where a payment step would attach.

## ADR-005: Realtime via Ably

- Convex remains the write path and persistence. After a message mutation commits, it schedules `internal.realtime.publish` (Ably REST) on channel `conversation:<id>`.
- Clients obtain Ably tokens from `POST /api/realtime/token`, which verifies the Clerk session, asks Convex for the caller's conversation IDs and issues a token whose capability is limited to `conversation:<id>` channels (subscribe, presence, publish for typing only).
- Without `ABLY_API_KEY` the UI falls back to Convex reactivity (messages still arrive live; typing/presence hidden).

## ADR-006: Listing video via Mux

- Host requests an upload URL (`convex/media.ts` action -> Mux direct upload, `cors_origin` = app URL, `passthrough` = listing ID).
- Mux webhooks (`/mux/webhook` Convex HTTP action, signature-verified with `MUX_WEBHOOK_SECRET`) set `listingVideos.status` and `playbackId`.
- Playback uses `@mux/mux-player-react`, lazy-loaded only on listing pages with a ready video.

## ADR-007: Cloudflare edge

- **Turnstile** on waitlist, contact and housing-request forms; tokens verified server-side in a Convex action before insert.
- **Rate limiting**: table-backed fixed-window limiter in `convex/lib/rateLimit.ts` for public writes (waitlist, contact, messages, booking requests).
- **R2** optional media origin (`R2_*` env); Convex storage remains the default.
- **CDN/WAF**: static and marketing routes are cacheable; security headers set in `next.config.ts`.

## ADR-008: Agent-ready surface

- Domain operations are typed Convex functions with validated args; agents call the same functions as the UI.
- Read API: `GET /api/v1/search?q=` and `GET /api/v1/listings/:id` return JSON using the same intent parser; documented in `public/openapi.json`. `public/llms.txt` describes the site for crawlers and agents.
- `auditLog` records privileged actions with actor, action, target and timestamp so agent actions are attributable.

## Threat model (STRIDE summary)

| Threat | Surface | Control |
|---|---|---|
| Spoofing | Convex mutations taking user IDs | server-side identity resolution only (ADR-002) |
| Tampering | Listing status, booking state | state machine guards; owner/admin checks; moderation required for publish |
| Repudiation | Admin actions | `auditLog` |
| Information disclosure | User PII via public queries | projected public profiles; messages readable only by participants |
| Denial of service | Public forms, messaging | Turnstile + rate limits; bounded queries (`take`, pagination) |
| Elevation of privilege | Role changes, admin pages | `requireAdmin` on every admin function; admin UI is cosmetic only |
