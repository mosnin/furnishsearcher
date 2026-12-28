"use node";
import { v } from "convex/values";
import { Resend } from "resend";
import { internalAction } from "./_generated/server";
import { authEmailSender, renderAuthEmail } from "./lib/authEmail";
import { userError } from "./lib/errors";

const otpType = v.union(
  v.literal("sign-in"),
  v.literal("email-verification"),
  v.literal("forget-password"),
  v.literal("change-email"),
);

/** Sends a sign-in email through Getaway's Resend path. Throws so the request fails visibly. */
export const deliver = internalAction({
  args: {
    message: v.union(
      v.object({
        kind: v.literal("otp"),
        email: v.string(),
        otp: v.string(),
        type: otpType,
      }),
      v.object({
        kind: v.literal("delete-account"),
        email: v.string(),
        url: v.string(),
      }),
    ),
  },
  returns: v.null(),
  handler: async (_ctx, { message }) => {
    const from = authEmailSender(process.env);
    if (!process.env.RESEND_API_KEY || !from)
      throw userError("Email delivery is not configured.");
    const { subject, text, html } = renderAuthEmail(message);
    const result = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from,
      to: message.email,
      subject,
      text,
      html,
    });
    if (result.error) throw userError("We could not send the email. Try again.");
    return null;
  },
});
