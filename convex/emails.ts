import { v } from "convex/values";
import { internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

/**
 * Email senders that need more than the generic notify() helper. All mail
 * goes through internal.mailer.send (Resend over fetch; no-op without
 * RESEND_API_KEY). Nothing here is client-callable.
 */

const appUrl = () => (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const oneLine = (s: string, max: number) => s.replace(/[\r\n]+/g, " ").trim().slice(0, max);

/**
 * Kept for convex/messages.ts (scheduled after a message is sent). Arguments
 * are unchanged; implementation now delegates to the mailer.
 */
export const sendNewMessageNotification = internalMutation({
  args: {
    toEmail: v.string(),
    toName: v.string(),
    fromName: v.string(),
    listingTitle: v.string(),
    messagePreview: v.string(),
    conversationId: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.scheduler.runAfter(0, internal.mailer.send, {
      to: args.toEmail,
      subject: `New message about "${oneLine(args.listingTitle, 80)}"`,
      heading: `New message from ${oneLine(args.fromName, 60)}`,
      paragraphs: [
        `Hi ${oneLine(args.toName, 60)},`,
        `${oneLine(args.fromName, 60)} sent you a message about "${oneLine(args.listingTitle, 120)}":`,
        oneLine(args.messagePreview, 280),
      ],
      ctaLabel: "Reply",
      ctaUrl: `${appUrl()}/dashboard/messages`,
    });
  },
});

/**
 * Sends one email per matching user (deduped across their saved searches)
 * when a listing is approved for the first time. Pages through saved searches
 * with alerts enabled so work stays bounded per transaction.
 */
export const sendSavedSearchAlerts = internalAction({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    const listing = await ctx.runQuery(internal.listings.getForAlert, { listingId });
    if (!listing) return { sent: 0 };
    const seenUsers = new Set<Id<"users">>();
    let cursor: string | null = null;
    let sent = 0;
    for (let page = 0; page < 100; page++) {
      const res: {
        matches: { savedSearchId: Id<"savedSearches">; userId: Id<"users">; name: string; email: string; firstName: string }[];
        isDone: boolean;
        continueCursor: string;
      } = await ctx.runQuery(internal.savedSearches.alertMatchesPage, {
        listingId,
        paginationOpts: { cursor, numItems: 200 },
      });
      const alerted: Id<"savedSearches">[] = [];
      for (const m of res.matches) {
        alerted.push(m.savedSearchId);
        if (seenUsers.has(m.userId)) continue;
        seenUsers.add(m.userId);
        await ctx.scheduler.runAfter(0, internal.mailer.send, {
          to: m.email,
          subject: `New match: ${oneLine(listing.title, 80)}`,
          heading: "A new listing matches your saved search",
          paragraphs: [
            `Hi ${oneLine(m.firstName, 60)},`,
            `"${oneLine(listing.title, 120)}" in ${listing.city}, ${listing.state} just went live and matches "${oneLine(m.name, 80)}".`,
            `${money(listing.price)}/month · ${listing.bedrooms === 0 ? "Studio" : `${listing.bedrooms} bed`} · ${listing.propertyType}`,
            "You can turn off alerts for this search from your dashboard.",
          ],
          ctaLabel: "View listing",
          ctaUrl: `${appUrl()}/listings/${listingId}`,
        });
        sent++;
      }
      if (alerted.length) await ctx.runMutation(internal.savedSearches.markAlerted, { ids: alerted });
      if (res.isDone) break;
      cursor = res.continueCursor;
    }
    return { sent };
  },
});
