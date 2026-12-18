import { v } from "convex/values";
import { internalAction } from "./_generated/server";

/**
 * Transactional email via the Resend HTTP API (fetch; no Node runtime needed).
 * No-ops with a log line when RESEND_API_KEY is unset, so dev and preview
 * deployments never fail because email is not configured.
 *
 * Callers: ctx.scheduler.runAfter(0, internal.mailer.send, {...}).
 */
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderEmail(opts: {
  heading: string;
  paragraphs: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  footer?: string;
}) {
  const brand = process.env.SITE_NAME ?? "FurnishFinder";
  const cta =
    opts.ctaLabel && opts.ctaUrl
      ? `<p style="margin:28px 0"><a href="${esc(opts.ctaUrl)}" style="background:#0f2044;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;display:inline-block">${esc(opts.ctaLabel)}</a></p>`
      : "";
  return `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,sans-serif;color:#111827">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;padding:32px">
<tr><td>
<p style="font-weight:700;color:#0f2044;margin:0 0 24px">${esc(brand)}</p>
<h1 style="font-size:20px;margin:0 0 16px">${esc(opts.heading)}</h1>
${opts.paragraphs.map((p) => `<p style="font-size:15px;line-height:1.6;margin:0 0 12px;color:#374151">${esc(p)}</p>`).join("")}
${cta}
<p style="font-size:12px;color:#6b7280;margin-top:32px">${esc(opts.footer ?? `You are receiving this because you have an account with ${brand}. Manage email preferences in your profile settings.`)}</p>
</td></tr></table></td></tr></table></body></html>`;
}

export const send = internalAction({
  args: {
    to: v.string(),
    subject: v.string(),
    heading: v.string(),
    paragraphs: v.array(v.string()),
    ctaLabel: v.optional(v.string()),
    ctaUrl: v.optional(v.string()),
    replyTo: v.optional(v.string()),
  },
  handler: async (_ctx, args) => {
    const key = process.env.RESEND_API_KEY;
    if (!key) {
      console.log(`[mailer] RESEND_API_KEY unset; skipped "${args.subject}"`);
      return { sent: false };
    }
    const from = process.env.EMAIL_FROM ?? "noreply@example.com";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: args.to,
        subject: args.subject,
        html: renderEmail(args),
        reply_to: args.replyTo,
      }),
    });
    if (!res.ok) {
      console.error(`[mailer] Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return { sent: false };
    }
    return { sent: true };
  },
});
