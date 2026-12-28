# Getaway demo verification

The Vercel preview runs the Next.js site and proxies first-party Better Auth
requests to Convex. The catalog uses sample listings. No payment, email delivery
or third-party identity check is required to demonstrate the booking flow.

## Account checks

1. Use a new address and a password of at least ten characters. Choose traveler,
   reach the traveler dashboard and reload. Sign out and log in again.
2. In a separate browser profile, repeat the check for a property owner. Save
   a draft with photos and check that it remains after a reload.
3. Use a separately assigned staff account for the administrator view. Confirm
   that a traveler and owner cannot enter the other workspace or the staff view.
4. Use two separate profiles to send a stay request to a sample owner. Reply,
   accept the stay and confirm that both the traveler and staff can see the
   result. Reload both inboxes to verify persistence.
5. On both /sign-in and /sign-up, delay script downloads while allowing the
   HTML to load. Fill both fields before releasing the scripts. When the session
   check returns, both values should remain intact and the submit button should
   work. Repeat in WebKit and Chromium. Switching the booking form between
   login and registration should clear the password and keep the email.

The preview does not send email confirmation or password recovery messages.
An unverified address cannot be used to claim an existing account. Production
keeps its verified-email checks. See tests/getaway-preview-auth.test.ts.

## Mobile and media checks

At 320, 375, 390 and 430 CSS pixels, apply a filter, toggle the list and map and
check that the controls remain on screen. Open Saved while signed out and switch
between the two account modes. Both should keep the original destination.

Start at the top of the homepage. The four five-second videos should play
through palms, skyline, Ibiza, the Pyrenees and back to palms. The initial
playback starts one second in. Each video has 120 frames and fades to white at
both ends. Check the active element's current source and time across the whole
loop. Loading the poster alone does not verify playback.

The lower edge uses a variable-radius blur in the footage and a white gradient
in app/getaway.css. Keep the soft focus in the encoded media because some mobile
browsers composite hardware video outside CSS backdrop filters. The source data
and scene order are recorded in public/media/source.json.

Test with MP4 requests blocked. The animated WebP should still rotate through
the same scenes. With reduced motion enabled, the poster should stay still until
Play is selected. Scroll down to check that the header remains translucent and
readable over the listing photos.

## Build checks

Run npm ci, npm run typecheck and npm test. The Vercel build uses
vercel-preview/build.mjs. Keep the preview catalog isolated from production.
Before any production rollout, confirm ownership and retention of the backend,
the production site origin and proxy credential, and the email delivery setup.
