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
   that the staff view is restricted to staff. Single-role accounts must opt in
   before opening the other workspace.
4. Use two separate profiles to send a stay request to a sample owner. Reply,
   accept the stay and confirm that both the traveler and staff can see the
   result. Reload both inboxes to verify persistence.
5. On both /sign-in and /sign-up, delay script downloads while allowing the
   HTML to load. Fill both fields before releasing the scripts. When the session
   check returns, both values should remain intact and the submit button should
   work. Repeat in WebKit and Chromium. Switching the booking form between
   login and registration should clear the password and keep the email.

6. Choose **Travel and host** at signup. Save a home, open Account, switch to
   hosting, open the listing editor and return to traveling. Check the saved
   home, log out and sign back in to verify the selected workspace persists.
   In Profile, save a photo, reload and remove it. The UIArc orb and Jiggicons
   Person should appear only without a usable photo.

The preview does not send email confirmation or password recovery messages.
An unverified address cannot be used to claim an existing account. Production
keeps its verified-email checks. See tests/getaway-preview-auth.test.ts.

## Mobile and media checks

At 320, 375, 390 and 430 CSS pixels, apply a filter, toggle the list and map and
check that the controls remain on screen. Open Saved while signed out and switch
between the two account modes. Both should keep the original destination.

Watch the 28-second reel through palms, skyline, Ibiza and the Pyrenees.
Each scene has seven seconds including a twelve-frame crossfade to the next shot.
The last transition returns directly to palms. Check for moving frames through
at least one restart, including a background and foreground cycle during the
transition. Both MP4s use a constant 30 fps. The mobile MP4 is 800 by 944. The wide version is 1920 by 832.

Keep all four clips, both posters and both animated fallbacks sharp. Only the
last 10% of the hero, at most 48 CSS pixels, should dissolve into the white
listing section. There are no playback controls. The source data and scene
order are recorded in public/media/source.json.

Block MP4 requests. The animated WebP should still rotate through the same
scenes. With reduced motion enabled, the still poster should remain visible
and the announcement should stop rotating. Check changes to that preference
while the page stays open. Scroll down to verify that the announcement leaves
the viewport and the frosted navigation stays pinned above the content.

Check the 88 sample homes in 24 destination rows across 13 countries.
Each home has a different cover and five photos. Owner uploads keep their
chosen order. See tests/home-collections.test.ts.

Try a full sentence in Where and select Show homes or press Enter. Check
the interpreted filters, then remove one and confirm the results change.

- A modern apartment in Tokyo under $2,000 a month returns one home.
- A villa with a pool in Bali returns two.
- A cozy flat with a balcony in Lisbon returns one.
- A two-bedroom apartment in Cape Town with ocean views returns one.
- A rustic beach house in the Florida Keys returns three.

Return home in the same tab to see only matches in the selected area. Remove
a filter to widen the results, or use All destinations to reset. The browser
stores the applied filters for this tab without requesting location access.
The international city catalog and region format are covered in geography.md.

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


## Private build assets

Jiggicons outline artwork is installed by the official CLI. Use
`npx jiggicons login` and `npm run icons` on a licensed development machine.
The preview build uses Vercel project identity to fetch only its private,
integrity-checked app assets. Anonymous requests must get 403. A license
key is never passed to the browser. The UIArc Avatar registry files remain
unchanged and the default image is UIArc’s ava-mitchell-96.webp.

## First signup

On a new account, both the modal and the full signup page open the welcome
before asking which workspace to use. The clip has no player controls.
Reduced Motion shows a still photograph and wordmark. The standalone
`/welcome` route replays the sequence without changing an account.

Check the destination photos on the Snapcn wheel, rounded home photos, the
Getaway wordmark and the live sky. Aurora plays once on signup when audio is
available. Returning logins and role switches bypass the welcome.

The local license holder can install Picker Commit with
`npx shadcn@latest add @snapcn/picker-commit` and the private registry
environment variable configured in components.json. Keep Pro source private.
The owner's offline package includes the customized scene for this app.

## Rounded controls and cards

Getaway registers Skiper63 once in the root layout. Its adjustable SVG
filter shapes the primary action backgrounds. The small glass switches use
native pill corners for a precise inset. Text, icons, the
hero and the cloud shader remain sharp. Swipe each photo row in Safari and
Chrome and check that the next card is visible during the swipe. Recheck
the Search and Create account buttons after switching tabs and after
rotating the phone. The app uses a shared clipping path for photo corners
so the browser can scroll the photos without blurring the image pixels.

## Mobile checks before a presentation

- On a phone, open the account dialog and the standalone sign-up page. Type
  an email, move the caret mid-word, delete one character and switch to the
  password field. With the keyboard open, check that typing stays in the
  field. Touch devices use the native caret. Desktop pointers retain the
  Skiper input animation when the browser exposes the insertion point.
- Check both ends of the account switch and the bottom navigation. The
  active highlight should be centered on the icon with an even inset.
  Verify Explore, Saved, Stays, Inbox and Account on a traveler account.
- On the waitlist, scroll to the final benefit and back. Collapse and expand
  the browser toolbar, then rotate the phone. The sky should fill the
  viewport without a blank frame. Check that entering a city still works.
- Swipe a city row horizontally, then scroll vertically. Open a home and
  check gallery progress, wrapping and the selected photo in the full-screen
  viewer. Privacy and Terms should show reading progress from 0 to 100%.
- On a new signup, the 195-frame welcome runs for 6.5 seconds at 30 fps.
  The submit gesture unlocks Aurora. Reduced motion keeps the same sound
  and uses a still image. If a browser suspends audio, the next tap during
  the welcome retries it. A device can still silence playback.
- Fetch the homepage as a link crawler. Check title, description, canonical
  URL and the absolute Open Graph and X image URLs. The 1200 by 630 PNG at
  /brand/getaway-clouds.png shows the white wordmark over a frame of the
  Getaway cloud shader. The image must load without signing in.

Component credits are available at /ui-credits.txt.

When checking a second Vercel branch, open its stable branch URL in a new
tab. Confirm that the canonical URL and social image point to that same
host. A commit built for a different branch can have the right UI but an
outdated image URL in its HTML.
