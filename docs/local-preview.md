# Local dashboard preview

Start from this application's directory with `npm run dev:preview` (or `node scripts/local-preview.mjs` with Node 24 on PATH). Then open **http://localhost:3006/local-preview**.

- **What the page does.** It signs into a reserved local account, `globe-preview-owner@example.test`, with an ordinary Better Auth email-code sign-in, then opens the real dashboard.
  - The local backend captures the code (`AUTH_DEV_CODE_CAPTURE=1`), and the server reads it with the local admin key. No form is needed and nothing is bypassed: the result is a normal session.
  - If a different account is already signed in, it is left alone; use a private window.
- **What the launcher does.**
  - It starts the existing anonymous local Convex database on 127.0.0.1:3210/3211, and Next on localhost:3006 with webpack.
  - It checks that the local backend has email delivery off, code capture on, and `SITE_URL=http://localhost:3006`. One-time setup: `npx convex env set AUTH_DEV_CODE_CAPTURE 1`, `npx convex env set SITE_URL http://localhost:3006`, `npx convex env set BETTER_AUTH_SECRET <random>`.
  - It sets up the reserved account as a property owner and creates two labelled private draft rentals.
  - No public listing, paid access, identity approval or booking is created.
  - The reserved email is written to the gitignored `.auth/.tmp/preview.json`.
- **Guards.**
  - The page and `/api/local-preview` exist only in development, with the explicit flag, a loopback frontend, a loopback Convex backend and auth site, and a reserved account file.
  - The endpoint also requires the exact Host and a same-origin request, and it rejects cross-site or foreign forwarded-host requests.
  - A production build returns 404 for both even with the flag set.
- **Other preview accounts.** `node scripts/local-role-previews.mjs` sets up the reserved local traveler and admin preview accounts the same way. The admin role is granted only by the existing local staff admin through `adminAccounts:update`.
- **Status.** Not run in the sandbox where this was migrated: the local Convex backend binary cannot be downloaded there. Run it once after pulling.
