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

Keep all four clips, both posters and both animated fallbacks sharp. Only the
last 10% of the hero, at most 48 CSS pixels, should dissolve into the white
listing section. There are no playback controls. The source data and scene
order are recorded in public/media/source.json.

Block MP4 requests. The animated WebP should still rotate through the same
scenes. With reduced motion enabled, the still poster should remain visible
and the announcement should stop rotating. Check changes to that preference
while the page stays open. Scroll down to verify that the announcement leaves
the viewport and the frosted navigation stays pinned above the content.

Check the first five sample homes on desktop. Each should display a different
cover while retaining every photo in its gallery. Owner uploads keep their
chosen order. See tests/preview-covers.test.ts.

Open account access from a listing. Both modes should have the same sky as
the standalone routes. The form should stay visible throughout the fade on
close, then reopen with empty fields. Submitting the login should preserve
the requested dates and guest count.

## Waitlist

1. Let the home announcement cycle through its three messages. Open the
   waitlist using the link. Check an invalid address and then submit a
   unique test address with a name, city and interest.
2. Submit the same address with different capitalization from /waitlist.
   Both submissions should get a confirmation without a list position.
3. Use the staff account in a separate profile to open /dashboard/admin/waitlist.
   Refresh and check for one entry with its original details and Announcement
   as the source. Check the entry in the CSV too. Keep exports private.
4. The preview supports collection, copying an address and CSV export.
   Email delivery and invitations require a configured mail provider.

## Build checks

Run npm ci, npm run typecheck and npm test. The Vercel build uses
vercel-preview/build.mjs. Keep the preview catalog isolated from production.
Before any production rollout, confirm ownership and retention of the backend,
the production site origin and proxy credential, and the email delivery setup.
