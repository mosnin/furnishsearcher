"use client";

import { useState } from "react";
import { useMutation, useQuery, usePaginatedQuery } from "convex/react";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { useAuthState } from "@/components/auth/use-account";
import { authClient } from "@/lib/auth-client";
import { errorMessage } from "@/lib/errors";
import { Turnstile, captchaHeaders, turnstileEnabled } from "@/components/turnstile";

export function MessageEmailSettings() {
  const { authUserId } = useAuthState();
  return authUserId ? <AccountEmailSettings key={authUserId} /> : null;
}

/**
 * Message-email notifications go to the sign-in email, and only once the server has
 * read that email as verified from the sign-in account (`setMessageEmails`).
 */
function AccountEmailSettings() {
  const settings = useQuery(api.emailContacts.settings, {});
  const setEmails = useMutation(api.emailContacts.setMessageEmails);
  const { user } = useAuthState();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [codeSent, setCodeSent] = useState(false),
    [code, setCode] = useState(""),
    [captcha, setCaptcha] = useState<string | null>(null),
    [captchaReset, setCaptchaReset] = useState(0);
  // Sending a code goes through the captcha check when Turnstile is on.
  const needsCode = Boolean(user && !user.emailVerified);
  async function run(action: () => Promise<void>, failure: string) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, failure));
    } finally {
      setBusy(false);
    }
  }
  const enable = () =>
    run(async () => {
      if (!user) throw new Error("Please sign in again.");
      if (!user.emailVerified) {
        const sent = await authClient.emailOtp.sendVerificationOtp(
          { email: user.email, type: "email-verification" },
          captchaHeaders(captcha),
        );
        // A Turnstile token is single use.
        if (turnstileEnabled) setCaptchaReset((n) => n + 1);
        if (sent.error) throw new Error("Could not send a code. Try again.");
        setCodeSent(true);
        return;
      }
      await setEmails({ enabled: true });
    }, "Could not save email settings.");
  const confirmCode = () =>
    run(async () => {
      if (!user) throw new Error("Please sign in again.");
      const result = await authClient.emailOtp.verifyEmail({
        email: user.email,
        otp: code,
      });
      if (result.error) throw new Error("That code is not right. Try again.");
      setCodeSent(false);
      setCode("");
      await setEmails({ enabled: true });
    }, "Could not confirm your email.");
  const disable = () =>
    run(
      () => setEmails({ enabled: false }).then(() => undefined),
      "Could not turn off message emails. Please try again.",
    );
  return (
    <section aria-labelledby="message-email-heading" className="space-y-3">
      <h2
        id="message-email-heading"
        className="text-base font-semibold text-gray-900"
      >
        Message emails
      </h2>
      {settings === undefined ? (
        <p role="status">Loading email settings…</p>
      ) : (
        <>
          <p className="text-sm text-gray-600">
            {settings.enabled && settings.confirmed
              ? `Message email notifications are on for ${settings.email}.`
              : settings.enabled
                ? "Message email notifications are paused. Refresh your email confirmation to resume."
                : "Message email notifications are off."}
          </p>
          {settings.confirmed && settings.expiresAt && (
            <p className="text-xs text-gray-500">
              Confirmation expires{" "}
              {new Date(settings.expiresAt).toLocaleDateString()}. Refresh after
              changing your account email.
            </p>
          )}
          {settings.mode === "test" && (
            <p className="text-xs text-amber-700">
              Test account confirmation. Production email setup and delivery
              remain unverified.
            </p>
          )}
          <p className="text-sm text-gray-600">
            Notifications may contain a message preview. Turning them off keeps
            your conversations available in the inbox. Emails already sent
            cannot be recalled. Only notifications that explicitly offer email
            replies can accept one. You can always reply in your inbox.
          </p>
          {needsCode && (
            <Turnstile onToken={setCaptcha} resetKey={captchaReset} />
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy || (needsCode && turnstileEnabled && !captcha)}
              onClick={enable}
            >
              {busy
                ? "Saving…"
                : settings.enabled
                  ? "Refresh email confirmation"
                  : "Turn on message emails"}
            </Button>
            {settings.enabled && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={disable}
              >
                Turn off message emails
              </Button>
            )}
            <Button type="button" variant="outline" asChild>
              <Link href="/account/security">Manage account email</Link>
            </Button>
          </div>
          {codeSent && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void confirmCode();
              }}
            >
              <label className="text-sm">
                Code sent to {user?.email}
                <input
                  className="mt-1 block w-32 rounded-md border px-3 py-2 tracking-widest"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  disabled={busy}
                />
              </label>
              <Button type="submit" disabled={busy || code.length !== 6}>
                Confirm email
              </Button>
            </form>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <EmailReplyActivity />
    </section>
  );
}

function EmailReplyActivity() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.inboundEmails.mine,
    {},
    { initialNumItems: 10 },
  );
  const reasons: Record<string, string> = {
    sender_mismatch:
      "Send from your confirmed account email, or reply in your inbox.",
    sender_unverified:
      "The sending email could not be authenticated. Reply in your inbox.",
    expired_binding:
      "This reply address expired or was disconnected. Use a recent notification or your inbox.",
    automated_email: "Automatic responses are not added to conversations.",
    attachments_only:
      "Attachments are not imported. Send a text reply or share a document in your stay workspace.",
    empty_reply: "No new reply text was found above the quoted notification.",
    message_too_long:
      "Send up to 2,000 characters of new reply text, or reply in your inbox.",
    blocked: "Messaging is unavailable between these accounts.",
    rate_limited:
      "You reached the message limit for now. Wait a little, then reply in your inbox.",
    conversation_unavailable: "The original conversation is unavailable.",
  };
  return (
    <div className="space-y-2 pt-3">
      <h3 className="text-sm font-semibold">Email reply activity</h3>
      {status === "LoadingFirstPage" ? (
        <p role="status" className="text-sm">
          Loading reply activity…
        </p>
      ) : results.length === 0 ? (
        <p className="text-xs text-gray-500">
          No email replies are recorded for your account. Replies without a
          recognized private reply address cannot appear here.
        </p>
      ) : (
        <ul className="space-y-2">
          {results.map((row) => (
            <li key={row.id} className="text-sm border rounded-lg p-3">
              <p>
                {row.state === "accepted"
                  ? "Added to conversation"
                  : row.state === "rejected"
                    ? "Reply was not added"
                    : "Processing reply"}{" "}
                · {new Date(row.createdAt).toLocaleString()}
              </p>
              {row.reason && (
                <p className="text-xs text-gray-600">
                  {reasons[row.reason] ??
                    "This email could not be imported. Reply in your inbox."}
                </p>
              )}
              {row.attachmentsOmitted && (
                <p className="text-xs text-gray-600">
                  Images and attachments were not included.
                </p>
              )}
              {row.conversationId && (
                <Link
                  className="text-xs underline"
                  href={`/dashboard/messages?conv=${row.conversationId}`}
                >
                  Open conversation
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {status === "CanLoadMore" && (
        <Button type="button" variant="outline" onClick={() => loadMore(10)}>
          More reply activity
        </Button>
      )}
      {status === "LoadingMore" && (
        <p role="status" className="text-xs">
          Loading more…
        </p>
      )}
    </div>
  );
}
