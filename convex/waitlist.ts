import { v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { canonicalEmail } from "../lib/email-contact";
import { userError } from "./lib/errors";
import { rateLimit } from "./lib/rateLimit";
import { verifyTurnstile } from "./lib/turnstile";
import { waitlistRole } from "./validators/waitlist";

/**
 * Public waitlist (area E). `join` verifies Turnstile when TURNSTILE_SECRET_KEY
 * is set and accepts no token when it is unset. The answer is the same whether
 * or not the address was already on the list, so the form cannot be used to
 * learn who signed up; an existing member learns their real place by email.
 * The admin side (list, invite, CSV export) is in admin.ts.
 */

/** Positions and totals are counted up to this many rows. */
const STATS_CAP = 5000;
const HOUR = 3_600_000;

function optionalText(value: string | undefined, label: string, max: number) {
  const text = value?.trim();
  if (!text) return undefined;
  if (text.length > max) throw userError(`${label} can be at most ${max} characters.`);
  return text;
}

export const join = action({
  args: {
    email: v.string(),
    name: v.optional(v.string()),
    role: v.optional(waitlistRole),
    city: v.optional(v.string()),
    source: v.optional(v.string()),
    turnstileToken: v.optional(v.string()),
  },
  returns: v.object({ position: v.number(), total: v.number() }),
  handler: async (ctx, { turnstileToken, ...args }): Promise<{ position: number; total: number }> => {
    await verifyTurnstile(turnstileToken);
    const result: { alreadyJoined: boolean; createdAt: number; email: string; name?: string } =
      await ctx.runMutation(internal.waitlist.add, args);
    // Counted in a read-only query, so the insert never reads the whole list and
    // concurrent joins do not conflict.
    const { position, total }: { position: number; total: number } = await ctx.runQuery(
      internal.waitlist.positionOf,
      { createdAt: result.createdAt },
    );
    await ctx.scheduler.runAfter(0, internal.emails.sendWaitlistEmail, {
      kind: result.alreadyJoined ? "already" : "joined",
      email: result.email,
      name: result.name,
      position,
      capped: position >= STATS_CAP,
      key: `waitlist-${result.alreadyJoined ? "again" : "joined"}-${result.createdAt}-${Math.floor(Date.now() / HOUR)}`,
    });
    // A repeat join reports the back of the line, as a new sign-up would see.
    return { position: result.alreadyJoined ? total : position, total };
  },
});

/** Validates, dedupes on the canonical address and inserts. Point reads only. */
export const add = internalMutation({
  args: {
    email: v.string(),
    name: v.optional(v.string()),
    role: v.optional(waitlistRole),
    city: v.optional(v.string()),
    source: v.optional(v.string()),
  },
  returns: v.object({
    alreadyJoined: v.boolean(),
    createdAt: v.number(),
    email: v.string(),
    name: v.optional(v.string()),
  }),
  handler: async (ctx, args) => {
    let email: string;
    try {
      email = canonicalEmail(args.email);
    } catch {
      throw userError("Enter a valid email address.");
    }
    const name = optionalText(args.name, "Name", 100);
    const city = optionalText(args.city, "City", 100);
    const source = optionalText(args.source, "Source", 60);
    // One address cannot be used to send itself (or someone else) a stream of
    // emails, and the whole form has a ceiling even with Turnstile.
    await rateLimit(ctx, `waitlist:email:${email}`, {
      max: 3,
      windowMs: 24 * HOUR,
      message: "This address was submitted several times today. Try again tomorrow.",
    });
    await rateLimit(ctx, "waitlist:global", {
      max: 300,
      windowMs: HOUR,
      message: "We are receiving a lot of sign-ups. Please try again later.",
    });
    const existing = await ctx.db
      .query("waitlist")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (existing)
      return {
        alreadyJoined: true,
        createdAt: existing.createdAt,
        email,
        ...(existing.name ? { name: existing.name } : {}),
      };
    const createdAt = Date.now();
    await ctx.db.insert("waitlist", {
      email,
      ...(name ? { name } : {}),
      ...(args.role ? { role: args.role } : {}),
      ...(city ? { city } : {}),
      ...(source ? { source } : {}),
      status: "waiting",
      createdAt,
    });
    return { alreadyJoined: false, createdAt, email, ...(name ? { name } : {}) };
  },
});

/** 1-based place of an entry created at `createdAt`, and the total, both capped. */
export const positionOf = internalQuery({
  args: { createdAt: v.number() },
  returns: v.object({ position: v.number(), total: v.number() }),
  handler: async (ctx, args) => {
    const ahead = await ctx.db
      .query("waitlist")
      .withIndex("by_created", (q) => q.lt("createdAt", args.createdAt))
      .take(STATS_CAP);
    const total = await ctx.db.query("waitlist").withIndex("by_created").take(STATS_CAP);
    return {
      position: ahead.length + 1,
      total: Math.max(total.length, ahead.length + 1),
    };
  },
});
