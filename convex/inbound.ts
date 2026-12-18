import { v } from "convex/values";
import { action, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { rateLimit } from "./lib/rateLimit";
import { verifyTurnstile } from "./lib/turnstile";
import { cleanOptional, normalizeEmail } from "./lib/bookingRules";

/** Contact / affiliate / press / newsletter intake. Admin side lives in admin.ts. */

const kind = v.union(v.literal("contact"), v.literal("affiliate"), v.literal("press"), v.literal("newsletter"));

export const submit = action({
  args: {
    kind,
    name: v.optional(v.string()),
    email: v.string(),
    subject: v.optional(v.string()),
    message: v.optional(v.string()),
    meta: v.optional(v.any()),
    turnstileToken: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ ok: true }> => {
    const ok = await verifyTurnstile(args.turnstileToken);
    if (!ok) throw new Error("Verification failed. Please try again.");
    let meta: string | undefined;
    if (args.meta !== undefined && args.meta !== null) {
      meta = typeof args.meta === "string" ? args.meta : JSON.stringify(args.meta);
      if (meta.length > 4000) throw new Error("Too much additional information.");
    }
    const row: { email: string; name?: string; subject?: string; message?: string } = await ctx.runMutation(
      internal.inbound.store,
      { kind: args.kind, name: args.name, email: args.email, subject: args.subject, message: args.message, meta }
    );
    const support = process.env.SUPPORT_EMAIL;
    if (support && args.kind !== "newsletter") {
      await ctx.scheduler.runAfter(0, internal.mailer.send, {
        to: support,
        subject: `[${args.kind}] ${row.subject ?? "New submission"}`.slice(0, 150),
        heading: `New ${args.kind} submission`,
        paragraphs: [
          `From: ${row.name ?? "(no name)"} <${row.email}>`,
          ...(row.subject ? [`Subject: ${row.subject}`] : []),
          row.message ?? "(no message)",
        ],
        replyTo: row.email,
      });
    }
    return { ok: true };
  },
});

export const store = internalMutation({
  args: {
    kind,
    name: v.optional(v.string()),
    email: v.string(),
    subject: v.optional(v.string()),
    message: v.optional(v.string()),
    meta: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const email = normalizeEmail(args.email);
    const name = cleanOptional(args.name, "Name", 100);
    const subject = cleanOptional(args.subject, "Subject", 200);
    const message = cleanOptional(args.message, "Message", 5000);
    if (args.kind !== "newsletter" && !message) throw new Error("Message cannot be empty.");
    await rateLimit(ctx, `inbound:${email}`, 5, 60 * 60_000);
    await rateLimit(ctx, "inbound:global", 120, 60_000);
    if (args.kind === "newsletter") {
      const dup = await ctx.db
        .query("inbound")
        .withIndex("by_kind_status", (q) => q.eq("kind", "newsletter").eq("status", "new"))
        .order("desc")
        .take(500);
      if (dup.some((d) => d.email === email)) return { email, name, subject, message };
    }
    await ctx.db.insert("inbound", {
      kind: args.kind,
      name,
      email,
      subject,
      message,
      meta: args.meta,
      status: "new",
      createdAt: Date.now(),
    });
    return { email, name, subject, message };
  },
});
