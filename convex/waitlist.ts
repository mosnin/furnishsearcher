import { v } from "convex/values";
import { action, internalMutation, internalQuery, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { rateLimit } from "./lib/rateLimit";
import { verifyTurnstile } from "./lib/turnstile";
import { cleanOptional, normalizeEmail } from "./lib/bookingRules";

/** Public waitlist (Turnstile-protected). Admin side lives in admin.ts. */

const role = v.union(v.literal("guest"), v.literal("host"), v.literal("both"));
const STATS_CAP = 5_000;

const appUrl = () => (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const join = action({
  args: {
    email: v.string(),
    name: v.optional(v.string()),
    role,
    city: v.optional(v.string()),
    source: v.optional(v.string()),
    referredBy: v.optional(v.string()),
    turnstileToken: v.optional(v.string()),
  },
  // The response is the same whether or not the email was already on the list,
  // so the form cannot be used to check who has signed up. An existing member
  // learns their real place by email instead.
  handler: async (ctx, args): Promise<{ position: number; total: number }> => {
    const ok = await verifyTurnstile(args.turnstileToken);
    if (!ok) throw new Error("Verification failed. Please try again.");
    const result: { alreadyJoined: boolean; email: string; createdAt: number } = await ctx.runMutation(
      internal.waitlist.joinInternal,
      {
        email: args.email,
        name: args.name,
        role: args.role,
        city: args.city,
        source: args.source,
        referredBy: args.referredBy,
      }
    );
    // Position is computed in a read-only query so the insert mutation does not
    // read the whole waitlist range (which would OCC-conflict with every concurrent join).
    const { position, total }: { position: number; total: number } = await ctx.runQuery(internal.waitlist.positionOf, {
      createdAt: result.createdAt,
    });
    const place = `${position > STATS_CAP ? `${STATS_CAP}+` : position}`;
    await ctx.scheduler.runAfter(0, internal.mailer.send, {
      to: result.email,
      subject: result.alreadyJoined ? "You're already on the waitlist" : "You're on the waitlist",
      heading: result.alreadyJoined ? "You're already on the list" : "You're on the list",
      paragraphs: [
        result.alreadyJoined
          ? `Someone, probably you, tried to join again with this email. You're still number ${place} on the waitlist; nothing changed.`
          : `Thanks for joining. You're number ${place} on the waitlist.`,
        "We'll email you as soon as your invite is ready.",
      ],
      ctaLabel: "Visit the site",
      ctaUrl: appUrl(),
    });
    // For a repeat join, report the back of the line, which is what a brand-new
    // signup would see, so both cases look the same to the caller.
    return { position: result.alreadyJoined ? total : position, total };
  },
});

/** Validates, dedupes and inserts. Point reads only (by_email), so concurrent joins do not conflict. */
export const joinInternal = internalMutation({
  args: {
    email: v.string(),
    name: v.optional(v.string()),
    role,
    city: v.optional(v.string()),
    source: v.optional(v.string()),
    referredBy: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const fields = {
      name: cleanOptional(args.name, "Name", 100),
      city: cleanOptional(args.city, "City", 100),
      source: cleanOptional(args.source, "Source", 100),
      referredBy: cleanOptional(args.referredBy, "Referral", 100),
    };
    await rateLimit(ctx, `waitlist:${email}`, 5, 60 * 60_000);
    await rateLimit(ctx, "waitlist:global", 300, 60_000);
    const existing = await ctx.db
      .query("waitlist")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (existing) return { alreadyJoined: true, email, createdAt: existing.createdAt };
    const now = Date.now();
    await ctx.db.insert("waitlist", { email, ...fields, role: args.role, status: "waiting", createdAt: now });
    return { alreadyJoined: false, email, createdAt: now };
  },
});

/** 1-based position of an entry created at `createdAt`, and the total (both capped at 5,000). */
export const positionOf = internalQuery({
  args: { createdAt: v.number() },
  handler: async (ctx, args) => {
    const ahead = await ctx.db
      .query("waitlist")
      .withIndex("by_created", (q) => q.lt("createdAt", args.createdAt))
      .take(STATS_CAP);
    const total = await ctx.db.query("waitlist").withIndex("by_created").take(STATS_CAP);
    return { position: ahead.length + 1, total: Math.max(total.length, ahead.length + 1) };
  },
});

/** Public, cheap-ish counter (capped at 5,000; UI shows "5,000+"). */
export const stats = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("waitlist").withIndex("by_created").take(STATS_CAP);
    return { total: rows.length, capped: rows.length >= STATS_CAP };
  },
});
