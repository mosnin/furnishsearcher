"use client";
import { confirmTouch } from "@/components/touch-feedback";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { prepareWelcome } from "@/components/welcome/welcome-sequence";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button, Input } from "@/components/ui-system/primitives";
import {
  Turnstile,
  captchaHeaders as captchaOptions,
  turnstileEnabled,
} from "@/components/turnstile";
import { previewOnly } from "@/lib/preview-services";
import { authClient, googleSignInEnabled } from "@/lib/auth-client";
import { safeReturnTo } from "@/lib/auth-redirect";
import { dashboardHome } from "@/lib/dashboard-access";
import { AuthSwitch } from "@/components/auth-tabs";
import { OtpInput } from "./otp-input";
import { authErrorMessage } from "./auth-errors";
import { errorMessage } from "@/lib/errors";

type Mode = "sign-in" | "sign-up" | "modal";
type Step =
  | { kind: "email" }
  | { kind: "password" }
  | { kind: "code"; email: string; purpose: "sign-in" | "email-verification" }
  | { kind: "finishing" }
  | { kind: "review" };

const REFERRAL_KEY = "globe.referral";
const RESEND_SECONDS = 60;

export function rememberReferral(code: string | null | undefined) {
  if (!code || !/^[A-Za-z0-9]{4,16}$/.test(code)) return;
  try {
    sessionStorage.setItem(REFERRAL_KEY, code.toUpperCase());
  } catch {
    /* storage may be unavailable (private mode); the link still works in this tab */
  }
}
function storedReferral() {
  try {
    return sessionStorage.getItem(REFERRAL_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Getaway's sign-in and sign-up form (02 section 5.1): email code first, an optional
 * password path, and Google only when configured. After any successful sign-in it
 * sets up the app account with `users.ensureCurrent` and routes on its status.
 */
export function AuthForm({
  mode,
  returnTo,
  referralCode,
  onDone,
}: {
  mode: Mode;
  returnTo?: string;
  referralCode?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const session = authClient.useSession();
  const { isAuthenticated } = useConvexAuth();
  const ensureCurrent = useMutation(api.users.ensureCurrent);
  const initialKind = previewOnly ? "password" : "email";
  const [step, setStep] = useState<Step>({ kind: initialKind });
  const [createInModal, setCreateInModal] = useState(false);
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const finishing = useRef(false);
  const registering = useRef(false);
  const target = safeReturnTo(returnTo, "");
  const signUp = mode === "sign-up" || createInModal;

  useEffect(() => {
    rememberReferral(referralCode);
    setReady(true);
  }, [referralCode]);

  useEffect(() => {
    if (step.kind !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step.kind]);

  // Already signed in (returning from Google, or a second tab): finish setup.
  useEffect(() => {
    if (session.data?.user && (step.kind === "email" || step.kind === "password")) setStep({ kind: "finishing" });
  }, [session.data?.user, step.kind]);

  const captchaHeaders = useCallback(() => captchaOptions(captcha), [captcha]);
  // A Turnstile token is single use.
  const spendCaptcha = () => {
    if (turnstileEnabled) setCaptchaReset((n) => n + 1);
  };

  // Runs once Convex holds a token for the new session.
  useEffect(() => {
    if (step.kind !== "finishing" || !isAuthenticated || finishing.current) return;
    finishing.current = true;
    void (async () => {
      try {
        const result = await ensureCurrent({ referralCode: storedReferral() });
        try {
          sessionStorage.removeItem(REFERRAL_KEY);
        } catch {}
        if (result.status === "link_review") {
          setStep({ kind: "review" });
          return;
        }
        confirmTouch();
        onDone?.();
        if (result.status === "pending_type") {
          const next = new URLSearchParams();
          if (target) next.set("redirect", target);
          if (registering.current) next.set("welcome", "1");
          router.replace(next.size ? `/onboarding?${next}` : "/onboarding");
          return;
        }
        if (mode === "modal") {
          if (target) router.replace(target);
          return;
        }
        router.replace(target || dashboardHome(result.user!.role));
      } catch (e) {
        finishing.current = false;
        const message = errorMessage(e, "");
        setError(
          /suspended/.test(message)
            ? "This account is suspended. Contact support if you think this is a mistake."
            : /no longer available/.test(message)
              ? "This account is no longer available."
              : /Confirm your email/.test(message)
                ? "Confirm your email with a code first."
                : "We could not open your account. Try again.",
        );
        await authClient.signOut();
        setStep({ kind: initialKind });
      }
    })();
  }, [step.kind, isAuthenticated, ensureCurrent, mode, onDone, router, target, initialKind]);

  async function sendCode(address: string, purpose: "sign-in" | "email-verification") {
    const result = await authClient.emailOtp.sendVerificationOtp(
      { email: address, type: purpose },
      captchaHeaders(),
    );
    spendCaptcha();
    if (result.error) throw result.error;
    setResendAt(Date.now() + RESEND_SECONDS * 1000);
    setNow(Date.now());
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(authErrorMessage(e as { code?: string; status?: number }));
    } finally {
      setBusy(false);
    }
  }

  const needsCaptcha = turnstileEnabled && !captcha;

  // Autofill can run before React attaches handlers. Keep credentials in the
  // browser fields and read their actual values when the user submits.
  function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const address = String(fields.get("email") ?? "").trim().toLowerCase();
    setEmail(address);
    void run(async () => {
      await sendCode(address, "sign-in");
      setCode("");
      setStep({ kind: "code", email: address, purpose: "sign-in" });
    });
  }

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const address = String(fields.get("email") ?? "").trim().toLowerCase();
    const password = String(fields.get("password") ?? "");
    registering.current = signUp;
    if (signUp) prepareWelcome();
    setEmail(address);
    void run(async () => {
      if (signUp) {
        const result = await authClient.signUp.email(
          { email: address, password, name: "" },
          captchaHeaders(),
        );
        spendCaptcha();
        if (result.error) throw result.error;
        if (result.data?.token) {
          setStep({ kind: "finishing" });
          return;
        }
        // Email verification is required before the first session; the server
        // has sent a code.
        setResendAt(Date.now() + RESEND_SECONDS * 1000);
        setCode("");
        setStep({ kind: "code", email: address, purpose: "email-verification" });
        return;
      }
      const result = await authClient.signIn.email(
        { email: address, password },
        captchaHeaders(),
      );
      spendCaptcha();
      if (result.error?.code === "EMAIL_NOT_VERIFIED") {
        setResendAt(Date.now() + RESEND_SECONDS * 1000);
        setCode("");
        setNotice("Confirm your email to finish signing in. We sent you a code.");
        setStep({ kind: "code", email: address, purpose: "email-verification" });
        return;
      }
      if (result.error) throw result.error;
      setStep({ kind: "finishing" });
    });
  }

  function verify(value = code) {
    if (step.kind !== "code" || value.length !== 6) return;
    if (step.purpose === "email-verification") {
      registering.current = true;
      prepareWelcome();
    }
    void run(async () => {
      const result =
        step.purpose === "sign-in"
          ? await authClient.signIn.emailOtp({ email: step.email, otp: value })
          : await authClient.emailOtp.verifyEmail({ email: step.email, otp: value });
      if (result.error) {
        setCode("");
        // The message asks for a new code, so do not make the user wait for
        // the local countdown. The server still rate-limits sends.
        if (
          result.error.code === "OTP_EXPIRED" ||
          result.error.code === "TOO_MANY_ATTEMPTS"
        )
          setResendAt(0);
        throw result.error;
      }
      setStep({ kind: "finishing" });
    });
  }

  function resend() {
    if (step.kind !== "code") return;
    void run(async () => {
      await sendCode(step.email, step.purpose);
      setCode("");
      setNotice(`We sent a new code to ${step.email}.`);
    });
  }

  function google() {
    void run(async () => {
      const back = `/sign-in${target ? `?redirect=${encodeURIComponent(target)}` : ""}`;
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: back,
        errorCallbackURL: back,
      });
      if (result.error) throw result.error;
    });
  }

  const errorText = error ? (
    <p className="w-auth-error" role="alert">
      {error}
    </p>
  ) : null;
  const captchaWidget = (
    <Turnstile onToken={setCaptcha} resetKey={captchaReset} className="w-auth-captcha" />
  );

  if (step.kind === "finishing")
    return (
      <div className="w-auth-form" aria-busy="true">
        <p className="w-auth-status" role="status">
          Opening your account…
        </p>
      </div>
    );

  if (step.kind === "review")
    return (
      <div className="w-auth-form">
        <h2 className="w-auth-step-title">We need to confirm your account</h2>
        <p className="w-auth-lead">
          This email belongs to an existing Getaway account that our team checks
          by hand before it can be used. We will email you when it is ready. Nothing
          in the account has changed.
        </p>
        <Link className="ds-button ds-button--primary w-full" href="/contact">
          Contact support
        </Link>
        <button
          type="button"
          className="w-auth-link"
          onClick={() => void authClient.signOut().then(() => router.replace("/"))}
        >
          Sign out
        </button>
      </div>
    );

  if (step.kind === "code") {
    const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
    return (
      <form
        className="w-auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          verify();
        }}
      >
        <h2 className="w-auth-step-title">Check your email</h2>
        <p className="w-auth-lead">
          Enter the 6-digit code we sent to <strong>{step.email}</strong>.{" "}
          <button
            type="button"
            className="w-auth-link"
            onClick={() => {
              setStep({ kind: "email" });
              setError("");
              setNotice("");
            }}
          >
            Change
          </button>
        </p>
        <OtpInput
          value={code}
          onChange={(value) => {
            setCode(value);
            if (error) setError("");
          }}
          onComplete={(value) => verify(value)}
          disabled={busy}
          invalid={Boolean(error)}
        />
        {errorText}
        {notice && !error ? (
          <p className="w-auth-note" role="status">
            {notice}
          </p>
        ) : null}
        <Button
          type="submit"
          className="w-full"
          disabled={busy || code.length !== 6}
        >
          {busy ? "Checking…" : "Continue"}
        </Button>
        {captchaWidget}
        <p className="w-auth-note">
          Didn’t get it? Check your spam folder.{" "}
          <button
            type="button"
            className="w-auth-link"
            disabled={busy || wait > 0 || needsCaptcha}
            onClick={resend}
          >
            {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
          </button>
        </p>
      </form>
    );
  }

  const usingPassword = step.kind === "password";
  return (
    <form
      className="w-auth-form"
      method="post"
      onSubmit={usingPassword ? submitPassword : submitEmail}
    >
      {mode === "modal" && (
        <div className="getaway-access-title">
          {previewOnly && (
            <AuthSwitch signup={signUp} disabled={busy} onChange={(value) => {
              if (value === createInModal) return;
              setCreateInModal(value);
              setError("");
              setNotice("");
            }} />
          )}
          <h2>{previewOnly ? (signUp ? "Create an account" : "Log in") : "Log in or sign up"}</h2>
        </div>
      )}
      {googleSignInEnabled ? (
        <>
          <Button
            variant="secondary"
            className="w-full w-auth-social"
            disabled={busy}
            onClick={google}
          >
            <GoogleMark />
            Continue with Google
          </Button>
          <div className="w-auth-divider" role="separator">
            <span>or</span>
          </div>
        </>
      ) : null}
      <label className="ds-field">
        <span>Email</span>
        <Input
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          required
          autoFocus={mode !== "modal"}
          defaultValue={email}
          aria-invalid={Boolean(error) || undefined}
          placeholder="you@example.com"
        />
      </label>
      {usingPassword ? (
        <label className="ds-field">
          <span>Password</span>
          <Input
            key={signUp ? "new-password" : "current-password"}
            type="password"
            name="password"
            autoComplete={signUp ? "new-password" : "current-password"}
            required
            minLength={signUp ? 10 : undefined}
            aria-invalid={Boolean(error) || undefined}
          />
          {signUp ? (
            <small className="w-auth-hint">At least 10 characters.</small>
          ) : null}
        </label>
      ) : null}
      {errorText}
      {captchaWidget}
      <Button
        type="submit"
        className="w-full"
        disabled={!ready || busy || needsCaptcha}
      >
        {busy
          ? "One moment…"
          : usingPassword
            ? signUp
              ? "Create account"
              : "Log in"
            : "Continue with email"}
      </Button>
      {!previewOnly && <button
        type="button"
        className="w-auth-link w-auth-switch"
        onClick={() => {
          setStep({ kind: usingPassword ? "email" : "password" });
          setError("");
        }}
      >
        {usingPassword ? "Email me a code instead" : "Use a password instead"}
      </button>}
      {mode !== "modal" && !previewOnly ? (
        <p className="w-auth-note w-auth-alt">
          {signUp ? "Already have an account? " : "New to Getaway? "}
          <Link
            className="w-auth-link"
            href={`${signUp ? "/sign-in" : "/sign-up"}${target ? `?redirect=${encodeURIComponent(target)}` : ""}`}
          >
            {signUp ? "Log in" : "Create an account"}
          </Link>
        </p>
      ) : null}
      <p className="w-auth-legal">
        By continuing you agree to our <Link href="/terms">Terms</Link> and{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </form>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M45.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.8-2.1 5.1-4.4 6.7v5.6h7.1c4.2-3.8 6.6-9.5 6.6-16.3z"
      />
      <path
        fill="#34A853"
        d="M24 46c6 0 11-2 14.6-5.3l-7.1-5.6c-2 1.3-4.5 2.1-7.5 2.1-5.8 0-10.6-3.9-12.4-9.1H4.3v5.7C7.9 41.1 15.4 46 24 46z"
      />
      <path
        fill="#FBBC05"
        d="M11.6 28.1c-.4-1.3-.7-2.7-.7-4.1s.3-2.8.7-4.1v-5.7H4.3C2.8 17.2 2 20.5 2 24s.8 6.8 2.3 9.8l7.3-5.7z"
      />
      <path
        fill="#EA4335"
        d="M24 10.8c3.3 0 6.2 1.1 8.5 3.3l6.3-6.3C35 4.2 30 2 24 2 15.4 2 7.9 6.9 4.3 14.2l7.3 5.7c1.8-5.2 6.6-9.1 12.4-9.1z"
      />
    </svg>
  );
}
