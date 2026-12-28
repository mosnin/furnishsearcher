"use client";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { previewOnly } from "@/lib/preview-services";
import { Modal, Button, Input } from "@/components/ui-system/primitives";
import { OtpInput } from "@/components/auth/otp-input";
import { authErrorMessage } from "@/components/auth/auth-errors";
import { useSignOutTo, useAuthState } from "@/components/auth/use-account";
import { authClient } from "@/lib/auth-client";
import { Turnstile, captchaHeaders, turnstileEnabled } from "@/components/turnstile";
import {
  AccountLoading,
  AccountSignIn,
} from "@/components/public-experience/account-state";

type Session = {
  id: string;
  token: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  userAgent?: string | null;
};
type Failure = { code?: string; status?: number } | null | undefined;

const STALE = new Set(["SESSION_NOT_FRESH", "SESSION_EXPIRED"]);
const when = (value: Date | string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/** "Chrome on macOS" from a user agent, or a plain fallback. */
function device(agent?: string | null) {
  if (!agent) return "Unknown device";
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox\//.test(agent)
      ? "Firefox"
      : /Chrome\//.test(agent)
        ? "Chrome"
        : /Safari\//.test(agent)
          ? "Safari"
          : "Browser";
  const os = /iPhone|iPad/.test(agent)
    ? "iOS"
    : /Android/.test(agent)
      ? "Android"
      : /Mac OS X/.test(agent)
        ? "macOS"
        : /Windows/.test(agent)
          ? "Windows"
          : /Linux/.test(agent)
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
}

function ReauthNote() {
  const signOutTo = useSignOutTo();
  return (
    <p className="w-auth-note">
      For your security, this needs a recent sign-in.{" "}
      <button
        type="button"
        className="w-auth-link"
        onClick={() =>
          void signOutTo("/sign-in?redirect=%2Faccount%2Fsecurity")
        }
      >
        Log in again
      </button>
    </p>
  );
}

function Section({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="w-security-section">
      <div className="w-security-row">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function SecurityPage() {
  const { isLoaded, isSignedIn, user } = useAuthState();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [dialog, setDialog] = useState<"email" | "password" | "delete" | null>(
    null,
  );
  const current = authClient.useSession().data?.session.token;

  const refresh = useCallback(async () => {
    const [list, accounts] = await Promise.all([
      authClient.listSessions(),
      authClient.listAccounts(),
    ]);
    setSessions((list.data as Session[] | null) ?? []);
    setHasPassword(
      (accounts.data ?? []).some(
        (account: { providerId: string }) => account.providerId === "credential",
      ),
    );
  }, []);
  useEffect(() => {
    if (isSignedIn) void refresh();
  }, [isSignedIn, refresh]);

  if (!isLoaded) return <AccountLoading />;
  if (!isSignedIn || !user) return <AccountSignIn returnTo="/account/security" />;
  const others = (sessions ?? []).filter((s) => s.token !== current);

  return (
    <main className="w-account-list-page w-security-page">
      <Link className="w-account-back" href="/account">
        Back to your account
      </Link>
      <header>
        <h1>Sign-in and security</h1>
        <p>Your sign-in email, password and the devices you’re logged in on.</p>
      </header>
      <Section
        title="Email"
        description={
          <>
            You log in with <strong>{user.email}</strong>.{!previewOnly && " Sign-in codes go here."}
          </>
        }
        action={
          !previewOnly && <button className="w-black-button" onClick={() => setDialog("email")}>
            Change email
          </button>
        }
      />
      <Section
        title="Password"
        description={
          hasPassword === null
            ? "Checking…"
            : hasPassword
              ? (previewOnly ? "Use a unique password of at least 10 characters." : "You can log in with your password or an email code.")
              : "Optional. You can always log in with an email code."
        }
        action={
          hasPassword === null ? null : (
            <button
              className="w-black-button"
              onClick={() => setDialog("password")}
            >
              {hasPassword ? "Change password" : "Set a password"}
            </button>
          )
        }
      />
      <Section
        title="Where you’re logged in"
        description="Log out of devices you don’t recognize."
        action={
          others.length ? (
            <button
              className="w-account-secondary-link w-security-text-action"
              onClick={async () => {
                await authClient.revokeOtherSessions();
                await refresh();
              }}
            >
              Log out other devices
            </button>
          ) : null
        }
      >
        {sessions === null ? (
          <p className="w-security-muted" role="status">
            Loading devices…
          </p>
        ) : (
          <ul className="w-security-sessions">
            {sessions.map((session) => (
              <li key={session.id}>
                <div>
                  <strong>{device(session.userAgent)}</strong>
                  <small>
                    {session.token === current
                      ? "This device"
                      : `Last active ${when(session.updatedAt)}`}
                  </small>
                </div>
                {session.token !== current ? (
                  <button
                    className="w-auth-link"
                    onClick={async () => {
                      await authClient.revokeSession({ token: session.token });
                      await refresh();
                    }}
                  >
                    Log out
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {!previewOnly && <Section
        title="Delete account"
        description="Close your Getaway account. We’ll email you a link to confirm."
        action={
          <button
            className="w-security-danger"
            onClick={() => setDialog("delete")}
          >
            Delete account
          </button>
        }
      />}
      <Modal
        open={dialog === "email"}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Change your email"
        className="w-auth-dialog"
      >
        {dialog === "email" ? (
          <ChangeEmail current={user.email} onDone={() => setDialog(null)} />
        ) : null}
      </Modal>
      <Modal
        open={dialog === "password"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={hasPassword ? "Change your password" : "Set a password"}
        className="w-auth-dialog"
      >
        {dialog === "password" ? (
          hasPassword ? (
            <ChangePassword
              onDone={async () => {
                setDialog(null);
                await refresh();
              }}
            />
          ) : (
            <SetPassword email={user.email} />
          )
        ) : null}
      </Modal>
      <Modal
        open={dialog === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Delete your account"
        className="w-auth-dialog"
      >
        {dialog === "delete" ? <DeleteAccount email={user.email} /> : null}
      </Modal>
    </main>
  );
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Failure>(null);
  const run = async (action: () => Promise<Failure | void>) => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      const failure = await action();
      if (failure) {
        setError(failure);
        return false;
      }
      return true;
    } catch {
      setError({});
      return false;
    } finally {
      setBusy(false);
    }
  };
  const message = error
    ? STALE.has(error.code ?? "")
      ? null
      : authErrorMessage(error)
    : "";
  return {
    busy,
    run,
    stale: Boolean(error && STALE.has(error.code ?? "")),
    errorNode: message ? (
      <p className="w-auth-error" role="alert">
        {message}
      </p>
    ) : null,
  };
}

function ChangeEmail({ current, onDone }: { current: string; onDone: () => void }) {
  const [step, setStep] = useState<"start" | "current" | "new" | "done">("start");
  const [newEmail, setNewEmail] = useState("");
  const [code, setCode] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const { busy, run, stale, errorNode } = useAction();

  async function start(event: FormEvent) {
    event.preventDefault();
    const ok = await run(async () => {
      // The code endpoint is behind the captcha check when Turnstile is on.
      const result = await authClient.emailOtp.sendVerificationOtp(
        { email: current, type: "email-verification" },
        captchaHeaders(captcha),
      );
      // A Turnstile token is single use.
      if (turnstileEnabled) setCaptchaReset((n) => n + 1);
      return result.error;
    });
    if (ok) {
      setCode("");
      setStep("current");
    }
  }
  async function confirmCurrent(otp = code) {
    const ok = await run(async () => {
      const result = await authClient.emailOtp.requestEmailChange({
        newEmail: newEmail.trim().toLowerCase(),
        otp,
      });
      return result.error;
    });
    setCode("");
    if (ok) setStep("new");
  }
  async function confirmNew(otp = code) {
    const ok = await run(async () => {
      const result = await authClient.emailOtp.changeEmail({
        newEmail: newEmail.trim().toLowerCase(),
        otp,
      });
      return result.error;
    });
    setCode("");
    if (ok) setStep("done");
  }

  if (step === "done")
    return (
      <div className="w-auth-form">
        <p className="w-auth-lead">
          Your sign-in email is now <strong>{newEmail.trim().toLowerCase()}</strong>.
          Message emails to your old address are turned off; you can turn them
          on again for the new one.
        </p>
        <Button className="w-full" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  if (step === "start")
    return (
      <form className="w-auth-form" onSubmit={start}>
        <p className="w-auth-lead">
          We’ll send a code to <strong>{current}</strong> first, then one to your
          new address.
        </p>
        <label className="ds-field">
          <span>New email</span>
          <Input
            type="email"
            autoComplete="email"
            required
            autoFocus
            value={newEmail}
            onChange={(e) => setNewEmail(e.currentTarget.value)}
          />
        </label>
        {errorNode}
        {stale ? <ReauthNote /> : null}
        <Turnstile onToken={setCaptcha} resetKey={captchaReset} className="w-auth-captcha" />
        <Button
          type="submit"
          className="w-full"
          disabled={busy || !newEmail.trim() || (turnstileEnabled && !captcha)}
        >
          {busy ? "Sending…" : "Send code"}
        </Button>
      </form>
    );
  const target = step === "current" ? current : newEmail.trim().toLowerCase();
  const submit = step === "current" ? confirmCurrent : confirmNew;
  return (
    <form
      className="w-auth-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p className="w-auth-lead">
        Enter the 6-digit code we sent to <strong>{target}</strong>.
      </p>
      <OtpInput
        value={code}
        onChange={setCode}
        onComplete={(value) => void submit(value)}
        disabled={busy}
        invalid={Boolean(errorNode)}
      />
      {errorNode}
      {stale ? <ReauthNote /> : null}
      <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
        {busy ? "Checking…" : step === "current" ? "Continue" : "Change email"}
      </Button>
    </form>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const { busy, run, stale, errorNode } = useAction();
  return (
    <form
      className="w-auth-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const ok = await run(async () => {
          const result = await authClient.changePassword({
            currentPassword,
            newPassword,
            revokeOtherSessions: true,
          });
          return result.error;
        });
        if (ok) onDone();
      }}
    >
      <label className="ds-field">
        <span>Current password</span>
        <Input
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.currentTarget.value)}
        />
      </label>
      <label className="ds-field">
        <span>New password</span>
        <Input
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          value={newPassword}
          onChange={(e) => setNewPassword(e.currentTarget.value)}
        />
        <small className="w-auth-hint">
          At least 10 characters. Your other devices will be logged out.
        </small>
      </label>
      {errorNode}
      {stale ? <ReauthNote /> : null}
      <Button
        type="submit"
        className="w-full"
        disabled={busy || !currentPassword || newPassword.length < 10}
      >
        {busy ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}

function SetPassword({ email }: { email: string }) {
  const signOutTo = useSignOutTo();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const { busy, run, errorNode } = useAction();
  if (!sent)
    return (
      <div className="w-auth-form">
        <p className="w-auth-lead">
          We’ll send a code to <strong>{email}</strong> to confirm it’s you.
          Setting a password logs you out on every device, including this one.
        </p>
        {errorNode}
        <Button
          className="w-full"
          disabled={busy}
          onClick={async () => {
            const ok = await run(async () => {
              const result = await authClient.emailOtp.requestPasswordReset({
                email,
              });
              return result.error;
            });
            if (ok) setSent(true);
          }}
        >
          {busy ? "Sending…" : "Send code"}
        </Button>
      </div>
    );
  return (
    <form
      className="w-auth-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const ok = await run(async () => {
          const result = await authClient.emailOtp.resetPassword({
            email,
            otp: code,
            password,
          });
          return result.error;
        });
        if (ok) await signOutTo("/sign-in?redirect=%2Faccount%2Fsecurity");
      }}
    >
      <p className="w-auth-lead">
        Enter the code we sent to <strong>{email}</strong> and choose a password.
      </p>
      <OtpInput value={code} onChange={setCode} disabled={busy} invalid={Boolean(errorNode)} />
      <label className="ds-field">
        <span>Password</span>
        <Input
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          value={password}
          onChange={(e) => setPassword(e.currentTarget.value)}
        />
        <small className="w-auth-hint">At least 10 characters.</small>
      </label>
      {errorNode}
      <Button
        type="submit"
        className="w-full"
        disabled={busy || code.length !== 6 || password.length < 10}
      >
        {busy ? "Saving…" : "Set password"}
      </Button>
    </form>
  );
}

function DeleteAccount({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  const { busy, run, stale, errorNode } = useAction();
  if (sent)
    return (
      <div className="w-auth-form">
        <p className="w-auth-lead">
          Check <strong>{email}</strong>. Your account is deleted only when you
          open the link in that email.
        </p>
      </div>
    );
  return (
    <div className="w-auth-form">
      <p className="w-auth-lead">When you confirm:</p>
      <ul className="w-security-consequences">
        <li>You can no longer log in, and your profile is hidden.</li>
        <li>Your rentals are unpublished and open housing requests are closed.</li>
        <li>
          Messages, accepted stays, documents and payment records are kept for
          the other people involved and for our records.
        </li>
        <li>Subscriptions are not cancelled automatically. Cancel them first.</li>
      </ul>
      {errorNode}
      {stale ? <ReauthNote /> : null}
      <Button
        variant="danger"
        className="w-full"
        disabled={busy}
        onClick={async () => {
          const ok = await run(async () => {
            const result = await authClient.deleteUser({ callbackURL: "/" });
            return result.error;
          });
          if (ok) setSent(true);
        }}
      >
        {busy ? "Sending…" : "Email me a confirmation link"}
      </Button>
    </div>
  );
}
