"use node";
import { internalAction, action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { Resend } from "resend";
import { userError } from "./lib/errors";
import { verifyTurnstile } from "./lib/turnstile";

const resend = {
  get emails() {
    return new Resend(process.env.RESEND_API_KEY).emails;
  },
};

/**
 * Transactional mail settings. Every sender needs RESEND_API_KEY and EMAIL_FROM,
 * and every link is built from NEXT_PUBLIC_APP_URL (04 H4). A missing setting
 * skips the email; it never falls back to another domain.
 */
function mailConfig() {
  const key = process.env.RESEND_API_KEY,
    from = process.env.EMAIL_FROM,
    base = process.env.NEXT_PUBLIC_APP_URL;
  if (!key || !from || !base) return null;
  try {
    const url = new URL(base);
    if (url.protocol !== "https:" && url.hostname !== "localhost") return null;
  } catch {
    return null;
  }
  return { from, link: (path: string) => new URL(path, base).toString() };
}

// ---------------------------------------------------------------------------
// Internal action — not publicly callable. Triggered by the sendMessage
// mutation via ctx.scheduler to notify the landlord of a new message.
// ---------------------------------------------------------------------------
export const sendNewMessageNotification = internalAction({
  args: {
    toEmail: v.string(),
    toName: v.string(),
    fromName: v.string(),
    listingTitle: v.string(),
    messagePreview: v.string(),
    conversationId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const conversationId = await ctx.runQuery(
      internal.messages.legacyNotificationConversation,
      { conversationId: args.conversationId, email: args.toEmail },
    );
    const config = mailConfig();
    if (!conversationId || !config) return null;
    try {
      await resend.emails.send({
        from: config.from,
        to: args.toEmail,
        subject: `New message about "${args.listingTitle}" on Getaway`,
        html: newMessageEmailHtml(
          { ...args, conversationId },
          config.link(
            `/dashboard/messages?conv=${encodeURIComponent(conversationId)}`,
          ),
        ),
      });
    } catch {
      /* Legacy jobs predate per-message delivery records. */
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Public action — called from the client after a user completes onboarding.
// ---------------------------------------------------------------------------
export const sendWelcomeEmail = action({
  args: {
    toEmail: v.string(),
    toName: v.string(),
    role: v.union(
      v.literal("tenant"),
      v.literal("landlord"),
      v.literal("admin"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, _args) => {
    if (!(await ctx.auth.getUserIdentity()))
      throw userError("Please sign in to continue.");
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return null;
    const recipient = await ctx.runMutation(
      internal.emailContacts.claimWelcome,
      {},
    );
    if (!recipient) return null;
    try {
      await resend.emails.send(
        {
          from: process.env.EMAIL_FROM,
          to: recipient.email,
          subject: "Welcome to Getaway",
          text: `Hi ${recipient.name},\n\nWelcome! Your account is ready. Sign in to your dashboard to manage your rental search or properties.`,
        },
        { idempotencyKey: `account-welcome-${recipient.userId}` },
      );
    } catch {
      /* A welcome email failure must not prevent completing onboarding. */
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Public action — called from the contact form.
// ---------------------------------------------------------------------------
export const sendContactEmail = action({
  args: {
    name: v.string(),
    email: v.string(),
    subject: v.string(),
    message: v.string(),
    turnstileToken: v.optional(v.string()),
  },
  returns: v.id("supportCases"),
  handler: async (
    ctx,
    args,
  ): Promise<import("./_generated/dataModel").Id<"supportCases">> => {
    // Same path as support.submitContactVerified: Turnstile, then the capped insert.
    const { turnstileToken, ...contact } = args;
    const verified = await verifyTurnstile(turnstileToken);
    return ctx.runMutation(internal.support.createContact, {
      ...contact,
      verified,
    });
  },
});

// ---------------------------------------------------------------------------
// Internal action — scheduled by approveListing mutation.
// ---------------------------------------------------------------------------
export const sendListingApprovedEmail = internalAction({
  args: {
    ownerId: v.optional(v.id("users")),
    toEmail: v.string(),
    toName: v.string(),
    listingTitle: v.string(),
    listingId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const config = mailConfig();
    const recipient = args.ownerId
      ? await ctx.runQuery(internal.accountOffboarding.activeOwnerRecipient, {
          userId: args.ownerId,
        })
      : null;
    if (!config || !recipient) return null;
    try {
      await resend.emails.send({
        from: config.from,
        to: recipient,
        subject: `Your listing "${args.listingTitle}" is live on Getaway`,
        html: noticeHtml({
          title: "Your listing is live",
          greeting: args.toName,
          paragraphs: [
            `Staff approved <strong>${escapeHtml(args.listingTitle)}</strong>, and it is now visible to travelers on Getaway.`,
            "Travelers can message you about it. You get an email for each new message when message emails are on.",
          ],
          action: {
            label: "View listing",
            href: config.link(`/listings/${encodeURIComponent(args.listingId)}`),
          },
        }),
      });
    } catch (e) {
      console.error("Failed to send listing approved email:", e);
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Internal action — waitlist confirmations (waitlist.join) and invites
// (admin.inviteFromWaitlist).
// ---------------------------------------------------------------------------
export const sendWaitlistEmail = internalAction({
  args: {
    kind: v.union(v.literal("joined"), v.literal("already"), v.literal("invite")),
    email: v.string(),
    name: v.optional(v.string()),
    position: v.optional(v.number()),
    capped: v.optional(v.boolean()),
    key: v.string(),
  },
  returns: v.null(),
  handler: async (_ctx, args): Promise<null> => {
    const config = mailConfig();
    if (!config) return null;
    const place =
      args.position === undefined
        ? ""
        : `${args.capped ? `${args.position.toLocaleString("en-US")}+` : args.position.toLocaleString("en-US")}`;
    const content =
      args.kind === "invite"
        ? {
            subject: "Your Getaway invite is ready",
            title: "Your invite is ready",
            paragraphs: [
              "Thanks for waiting. You can now create your Getaway account with this email address.",
              "Sign up to search monthly stays or list a furnished home.",
            ],
            action: { label: "Create your account", href: config.link("/sign-up") },
          }
        : args.kind === "already"
          ? {
              subject: "You are already on the Getaway waitlist",
              title: "You are already on the list",
              paragraphs: [
                `Someone, probably you, tried to join again with this address. You are still number ${place} on the waitlist, and nothing changed.`,
                "We will email you when your invite is ready.",
              ],
              action: { label: "Visit Getaway", href: config.link("/") },
            }
          : {
              subject: "You are on the Getaway waitlist",
              title: "You are on the list",
              paragraphs: [
                `Thanks for joining. You are number ${place} on the waitlist.`,
                "We will email you when your invite is ready.",
              ],
              action: { label: "Visit Getaway", href: config.link("/") },
            };
    try {
      await resend.emails.send(
        {
          from: config.from,
          to: args.email,
          subject: content.subject,
          html: noticeHtml({
            title: content.title,
            greeting: args.name ?? "there",
            paragraphs: content.paragraphs,
            action: content.action,
            footer: "You are receiving this because this address joined the Getaway waitlist.",
          }),
        },
        { idempotencyKey: args.key },
      );
    } catch (e) {
      console.error("Failed to send waitlist email:", e);
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Internal action — scheduled by rejectListing mutation.
// ---------------------------------------------------------------------------
export const sendListingRejectedEmail = internalAction({
  args: {
    ownerId: v.optional(v.id("users")),
    toEmail: v.string(),
    toName: v.string(),
    listingTitle: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const config = mailConfig();
    const recipient = args.ownerId
      ? await ctx.runQuery(internal.accountOffboarding.activeOwnerRecipient, {
          userId: args.ownerId,
        })
      : null;
    if (!config || !recipient) return null;
    try {
      await resend.emails.send({
        from: config.from,
        to: recipient,
        subject: `Update on your listing "${args.listingTitle}" on Getaway`,
        html: noticeHtml({
          title: "Your listing needs changes",
          greeting: args.toName,
          paragraphs: [
            `Staff reviewed <strong>${escapeHtml(args.listingTitle)}</strong> and did not approve this revision.`,
            "Open the listing in your dashboard to read the review note, make the changes and request a new review.",
          ],
          action: {
            label: "Open your listings",
            href: config.link("/dashboard/landlord/listings"),
          },
        }),
      });
    } catch (e) {
      console.error("Failed to send listing rejected email:", e);
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Internal action — triggered when a new listing is published that may match
// saved searches with email alerts enabled.
// ---------------------------------------------------------------------------
export const sendSavedSearchAlerts = internalAction({
  args: {
    listingId: v.string(),
    listingTitle: v.string(),
    city: v.string(),
    state: v.string(),
    price: v.number(),
    bedrooms: v.number(),
    petFriendly: v.boolean(),
    propertyType: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    await ctx.runMutation(internal.searchAlerts.start, {
      listingId: args.listingId,
    });
    return null;
  },
});

// ---------------------------------------------------------------------------
// HTML templates. Getaway's monochrome look: white card, charcoal button, the
// lowercase wordmark as text. Every interpolated value is escaped or a URL
// built from NEXT_PUBLIC_APP_URL.
// ---------------------------------------------------------------------------

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

/** Trusted HTML fragments only in `paragraphs`; callers escape their values. */
function noticeHtml(args: {
  title: string;
  greeting: string;
  paragraphs: string[];
  action: { label: string; href: string };
  footer?: string;
}): string {
  const body = args.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;color:#303030;line-height:1.6;">${p}</p>`,
    )
    .join("\n              ");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(args.title)} | Getaway</title>
</head>
<body style="margin:0;padding:0;background:#f7f7f7;font-family:${FONT};">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f7f7f7;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e8e8ed;border-radius:12px;">
          <tr>
            <td style="padding:28px 40px 0;">
              <span style="font-size:22px;font-weight:600;color:#242424;letter-spacing:-1px;">Getaway</span>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 40px 32px;">
              <h1 style="margin:0 0 16px;font-size:22px;font-weight:600;color:#242424;letter-spacing:-0.5px;">${escapeHtml(args.title)}</h1>
              <p style="margin:0 0 16px;font-size:15px;color:#303030;">Hi ${escapeHtml(args.greeting)},</p>
              ${body}
              <a href="${escapeHtml(args.action.href)}"
                 style="display:inline-block;margin-top:8px;background:#303030;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;padding:12px 24px;border-radius:8px;">
                ${escapeHtml(args.action.label)}
              </a>
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid #e8e8ed;padding:18px 40px;">
              <p style="margin:0;font-size:12px;color:#616161;line-height:1.5;">${escapeHtml(args.footer ?? "You are receiving this because you have an account on Getaway.")}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

interface NewMessageArgs {
  toName: string;
  fromName: string;
  listingTitle: string;
  messagePreview: string;
  conversationId: string;
}

function newMessageEmailHtml(args: NewMessageArgs, href: string): string {
  const preview = args.messagePreview.slice(0, 200);
  return noticeHtml({
    title: "You have a new message",
    greeting: args.toName,
    paragraphs: [
      `<strong>${escapeHtml(args.fromName)}</strong> sent you a message about <strong>${escapeHtml(args.listingTitle)}</strong>:`,
      `<span style="display:block;border-left:3px solid #e8e8ed;padding-left:12px;color:#616161;">${escapeHtml(preview)}${args.messagePreview.length > 200 ? "…" : ""}</span>`,
    ],
    action: { label: "View message", href },
    footer: "You are receiving this because you list a property on Getaway.",
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
