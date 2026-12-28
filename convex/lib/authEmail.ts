/**
 * How a sign-in email (code, deletion link) is delivered. Pure so it can be tested.
 *
 * - "resend": RESEND_API_KEY and a sender address are set. Always used when available.
 * - "capture": local only. Writes the code to `devAuthCodes` for scripts/local-preview.
 * - "console": local only. Prints the code in the Convex backend log.
 * - "unavailable": nothing can deliver it. The request fails with a plain message.
 *
 * Local means NODE_ENV is not "production" AND the deployment's own site URL is a
 * loopback http origin. A cloud deployment therefore never logs or stores a code,
 * whatever NODE_ENV says (risk R6 in 02-better-auth-plan.md).
 */
export type AuthEmailRoute = "resend" | "capture" | "console" | "unavailable";

type Env = Record<string, string | undefined>;

export function authEmailSender(env: Env) {
  return env.AUTH_EMAIL_FROM || env.EMAIL_FROM || undefined;
}

export function isLocalDeployment(env: Env) {
  if (env.NODE_ENV === "production") return false;
  try {
    const site = new URL(env.CONVEX_SITE_URL ?? "");
    return (
      site.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(site.hostname) &&
      !site.username &&
      !site.password
    );
  } catch {
    return false;
  }
}

export function authEmailRoute(env: Env): AuthEmailRoute {
  if (env.RESEND_API_KEY && authEmailSender(env)) return "resend";
  if (!isLocalDeployment(env)) return "unavailable";
  return env.AUTH_DEV_CODE_CAPTURE === "1" ? "capture" : "console";
}

export type AuthEmail =
  | {
      kind: "otp";
      email: string;
      otp: string;
      type: "sign-in" | "email-verification" | "forget-password" | "change-email";
    }
  | { kind: "delete-account"; email: string; url: string };

const OTP_SUBJECT: Record<string, string> = {
  "sign-in": "Your Getaway sign-in code",
  "email-verification": "Confirm your email for Getaway",
  "forget-password": "Reset your Getaway password",
  "change-email": "Confirm your new email for Getaway",
};

const OTP_LEAD: Record<string, string> = {
  "sign-in": "Use this code to log in to Getaway.",
  "email-verification": "Use this code to confirm your email address.",
  "forget-password": "Use this code to reset your password.",
  "change-email": "Use this code to confirm your new email address.",
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Getaway's monochrome register: white card, black type, one black action.
function frame(title: string, body: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f7f7f7;font-family:'Instrument Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#000;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f7f7f7;padding:40px 16px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" role="presentation" style="max-width:480px;width:100%;background:#ffffff;border:1px solid #eaeaea;border-radius:24px;">
        <tr><td style="padding:32px 32px 8px;font-size:22px;font-weight:600;letter-spacing:-0.4px;">Getaway</td></tr>
        <tr><td style="padding:8px 32px 32px;">${body}</td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:12px;color:#777;">If you did not ask for this, you can ignore this email.</p>
    </td></tr>
  </table>
</body>
</html>`;
}

export function renderAuthEmail(message: AuthEmail) {
  if (message.kind === "otp") {
    const subject = OTP_SUBJECT[message.type];
    const lead = OTP_LEAD[message.type];
    const text = `${lead}\n\n${message.otp}\n\nThe code expires in 10 minutes. If you did not ask for it, you can ignore this email.`;
    const html = frame(
      subject,
      `<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#333;">${escapeHtml(lead)}</p>
       <p style="margin:0 0 20px;font-size:32px;font-weight:600;letter-spacing:8px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(message.otp)}</p>
       <p style="margin:0;font-size:14px;color:#777;">The code expires in 10 minutes.</p>`,
    );
    return { subject, text, html };
  }
  const subject = "Confirm deleting your Getaway account";
  const text = `Open this link to permanently delete your Getaway account:\n\n${message.url}\n\nYour listings will be unpublished and open housing requests closed. The link expires in 24 hours. If you did not ask for this, ignore this email and your account stays as it is.`;
  const html = frame(
    subject,
    `<p style="margin:0 0 20px;font-size:16px;line-height:1.5;color:#333;">Open this link to permanently delete your Getaway account. Your listings will be unpublished and open housing requests closed.</p>
     <p style="margin:0 0 20px;"><a href="${escapeHtml(message.url)}" style="display:inline-block;background:#000;color:#fff;font-size:15px;font-weight:500;text-decoration:none;padding:12px 24px;border-radius:999px;">Delete my account</a></p>
     <p style="margin:0;font-size:14px;color:#777;">The link expires in 24 hours.</p>`,
  );
  return { subject, text, html };
}
