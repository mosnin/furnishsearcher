import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";

const appUrl = () => (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/**
 * In-app notification + optional email, in one call from any mutation.
 * Respects users.emailNotifications (default on).
 */
export async function notify(
  ctx: MutationCtx,
  userId: Id<"users">,
  n: {
    type: string;
    title: string;
    body?: string;
    link?: string;
    email?: { subject: string; paragraphs: string[]; ctaLabel?: string };
  }
) {
  await ctx.db.insert("notifications", {
    userId,
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    read: false,
    createdAt: Date.now(),
  });
  if (!n.email) return;
  const user = await ctx.db.get(userId);
  if (!user || user.emailNotifications === false || !user.email) return;
  await ctx.scheduler.runAfter(0, internal.mailer.send, {
    to: user.email,
    subject: n.email.subject,
    heading: n.title,
    paragraphs: n.email.paragraphs,
    ctaLabel: n.email.ctaLabel,
    ctaUrl: n.link ? `${appUrl()}${n.link}` : undefined,
  });
}
