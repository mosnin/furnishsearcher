# Deleted sign-in accounts

Account deletion now runs through Better Auth (see `docs/auth.md`). It replaces the Clerk `user.deleted` webhook and the daily reconciliation job.

- **Start.** The owner asks for deletion on `/account/security`, and a confirmation link goes to their sign-in email.
  - Opening the link deletes the Better Auth user.
  - The `user.onDelete` trigger (`convex/auth.ts`) runs `offboardNativeUser` in the same transaction.
- **The app row.** It is kept as a tombstone with `offboardedAt`.
  - Message-email and phone proofs and phone-sharing consent are removed.
  - Shared account lookups (`isActiveDoc`, `findActiveUser`, `requireUser`) treat the row as gone from that moment, including for a still-valid token.
  - Paged maintenance unpublishes the owner's rentals and closes open housing requests.
  - A replayed trigger is a no-op.
  - Signing up again with the same email creates a new, separate account; the deleted one is never reactivated.
- **Kept.**
  - Messages, accepted stays, legal documents and financial records stay available to the other participant, and the removed party is shown as `Account removed`.
  - A deleted staff account loses its privileges.
- **Not done.** Deletion does not cancel or refund subscriptions or stays, erase personal data, revoke external signing links already created, or define a production retention policy. Those need explicit product policy.
- **Legacy markers.** Rows deleted under Clerk carry `clerkDeletedAt` or a webhook tombstone, and both still count as removed. `authMigration:backfillOffboarded` copies them onto `offboardedAt` once and skips rows already done (docs/auth.md, runbook).

## Evidence

- `tests/account-offboarding.test.ts` has eight lifecycle cases: retained identities, historical access for the surviving participant, deletion before onboarding, deleted staff, pagination, replayed triggers, re-sign-up as a new account, and unchanged subscriptions and stays.
- `tests/auth-legacy-linking.test.ts` covers the backfill.
