"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuth, useUser, useSignIn, useSignUp } from "@clerk/react";
import { Button, Input } from "@/components/ui-system/primitives";
import { OtpInput } from "@/components/auth/otp-input";
import { safeReturnTo } from "@/lib/auth-redirect";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import { dashboardHome } from "@/lib/dashboard-access";

type Props = {
  mode: "sign-in" | "sign-up" | "modal";
  returnTo?: string;
  referralCode?: string;
  onDone?: () => void;
};
type Step = "password" | "email" | "verify" | "login-code" | "second-factor";
export function rememberReferral(_code?: string | null) {}

function message(error: unknown) {
  type Failure = { code: string; longMessage?: string; message?: string };
  const e =
    (error as { errors?: Failure[] })?.errors?.[0] ?? (error as Failure);
  switch (e?.code) {
    case "form_password_incorrect":
    case "form_identifier_not_found":
      return "That email and password did not match. Try again or use an email code.";
    case "form_identifier_exists":
      return "That email already has an account. Log in instead.";
    case "form_code_incorrect":
      return "That code didn’t match. Check your email and try again.";
    case "too_many_requests":
      return "Please wait a moment before trying again.";
    default:
      return (
        e?.longMessage ||
        e?.message ||
        "We couldn’t complete that step. Please try again."
      );
  }
}

export function AuthForm({ mode, returnTo, onDone }: Props) {
  const { getToken } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const ensureCurrent = useMutation(api.users.ensureCurrent);
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();
  const { user, isLoaded, isSignedIn } = useUser();
  const [create, setCreate] = useState(mode === "sign-up");
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [slow, setSlow] = useState(false);
  const leaving = useRef(false);
  const target = safeReturnTo(returnTo, "");
  const ready = isLoaded;
  const checking =
    step === "verify" || step === "login-code" || step === "second-factor";

  useEffect(() => {
    if (!ready) {
      const timer = setTimeout(() => setSlow(true), 8500);
      return () => clearTimeout(timer);
    }
  }, [ready]);
  useEffect(() => {
    if (wait > 0) {
      const timer = setTimeout(() => setWait((n) => n - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [wait]);
  useEffect(() => {
    if (!isSignedIn || !user || leaving.current) return;
    if (!isAuthenticated) {
      const handle = setTimeout(
        () =>
          setError(
            "Your account is taking longer to open. Reload this page to try again.",
          ),
        18000,
      );
      return () => clearTimeout(handle);
    }
    let stopped = false;

    async function finish() {
      // A fresh token prevents an expired session from bouncing between pages.
      try {
        await getToken();
        const response = await fetch("/api/auth/get-session", {
          cache: "no-store",
        });
        const session = await response.json();
        if (!response.ok || session?.user?.id !== user?.id) throw new Error();
        if (stopped || leaving.current) return;
        const { status, user: account } = await ensureCurrent({});
        if (stopped || leaving.current) return;
        leaving.current = true;
        if (!account || status !== "ready") {
          window.location.replace(
            "/onboarding" +
              (target && !target.startsWith("/onboarding")
                ? "?redirect=" + encodeURIComponent(target)
                : ""),
          );
        } else if (onDone) onDone();
        else window.location.replace(target || dashboardHome(account.role));
      } catch (cause) {
        if (!stopped)
          setError(
            errorMessage(
              cause,
              "We couldn’t open your session. Reload this page to try again.",
            ),
          );
      }
    }
    void finish();
    return () => {
      stopped = true;
    };
  }, [
    isSignedIn,
    user,
    onDone,
    target,
    getToken,
    isAuthenticated,
    ensureCurrent,
  ]);

  const startCode = (step: Step) => {
    setPassword("");
    setCode("");
    setStep(step);
    setWait(30);
  };
  async function check(operation: Promise<{ error: unknown }>) {
    const { error } = await operation;
    if (error) throw error;
  }
  async function sendLoginCode(second = false) {
    if (second) await check(signIn.mfa.sendEmailCode());
    else await check(signIn.emailCode.sendCode({ emailAddress: email.trim() }));
    startCode(second ? "second-factor" : "login-code");
  }
  async function run(action: () => Promise<void>) {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(message(e));
      setCode("");
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const address = email.trim().toLowerCase();
      if (create) {
        if (step === "verify")
          await check(signUp.verifications.verifyEmailCode({ code }));
        else await check(signUp.password({ emailAddress: address, password }));
        if (signUp.status === "complete") {
          await check(signUp.finalize({ navigate: () => {} }));
        } else if (signUp.unverifiedFields.includes("email_address")) {
          await check(signUp.verifications.sendEmailCode());
          startCode("verify");
        } else {
          setError(
            "Please complete the security check to create your account.",
          );
        }
        return;
      }
      if (step === "email") return sendLoginCode();
      if (step === "second-factor")
        await check(signIn.mfa.verifyEmailCode({ code }));
      else if (step === "login-code")
        await check(signIn.emailCode.verifyCode({ code }));
      else await check(signIn.password({ identifier: address, password }));
      if (signIn.status === "complete") {
        await check(signIn.finalize({ navigate: () => {} }));
      } else if (
        signIn.status === "needs_second_factor" ||
        signIn.status === "needs_client_trust"
      ) {
        await sendLoginCode(true);
      } else {
        setPassword("");
        setStep("email");
        setError("Confirm your identity with an email code.");
      }
    });
  }
  const change = (next: Step) => {
    setStep(next);
    setPassword("");
    setCode("");
    setError("");
  };
  const resend = () =>
    void run(async () => {
      if (step === "verify") {
        await check(signUp.verifications.sendEmailCode());
        startCode("verify");
      } else await sendLoginCode(step === "second-factor");
    });

  return (
    <form className="w-auth-form" onSubmit={submit}>
      {checking ? (
        <>
          <p className="w-auth-lead">
            Enter the six-digit code sent to{" "}
            <strong style={{ overflowWrap: "anywhere" }}>{email.trim()}</strong>
            .
          </p>
          <OtpInput
            value={code}
            onChange={setCode}
            invalid={!!error}
            disabled={busy}
          />
        </>
      ) : (
        <>
          <label className="ds-field">
            <span>Email</span>
            <Input
              type="email"
              name="email"
              disabled={!ready || busy}
              autoComplete="email"
              inputMode="email"
              required
              autoFocus={mode !== "modal"}
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
          </label>
          {step === "password" && (
            <label className="ds-field">
              <span>Password</span>
              <Input
                type="password"
                name="password"
                disabled={!ready || busy}
                autoComplete={create ? "new-password" : "current-password"}
                minLength={create ? 15 : undefined}
                required
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
              />
              {create && (
                <small className="w-auth-hint">
                  Use at least 15 characters.
                </small>
              )}
            </label>
          )}
          {create && <div id="clerk-captcha" />}
        </>
      )}
      {!!error && (
        <p role="alert" className="w-auth-error" style={{ color: "#ac2535" }}>
          {error}
        </p>
      )}
      {!ready && slow && (
        <p role="alert">
          Sign-in is taking longer than usual.{" "}
          <button
            type="button"
            className="w-auth-link"
            onClick={() => location.reload()}
          >
            Reload
          </button>
        </p>
      )}
      <Button
        type="submit"
        className="w-full"
        disabled={
          !ready ||
          busy ||
          (checking
            ? code.length !== 6
            : !email.trim() || (step === "password" && !password))
        }
      >
        {busy
          ? "One moment…"
          : checking
            ? "Verify code"
            : create
              ? "Create account"
              : step === "email"
                ? "Send email code"
                : "Log in"}
      </Button>
      {checking ? (
        <>
          <button
            type="button"
            className="w-auth-link"
            disabled={busy || wait > 0}
            onClick={resend}
          >
            {wait > 0 ? "Resend code in " + wait + "s" : "Resend code"}
          </button>
          <button
            type="button"
            className="w-auth-link"
            onClick={() => change("password")}
          >
            Change email
          </button>
        </>
      ) : (
        <>
          {!create && (
            <button
              type="button"
              className="w-auth-link w-auth-switch"
              onClick={() => change(step === "email" ? "password" : "email")}
            >
              {step === "email"
                ? "Use a password instead"
                : "Email me a code instead"}
            </button>
          )}
          <p className="w-auth-note w-auth-alt">
            {create ? "Already have an account? " : "New to globe? "}
            {mode === "modal" ? (
              <button
                type="button"
                className="w-auth-link"
                onClick={() => {
                  setCreate(!create);
                  change("password");
                }}
              >
                {create ? "Log in" : "Create an account"}
              </button>
            ) : (
              <Link
                className="w-auth-link"
                href={
                  (create ? "/sign-in" : "/sign-up") +
                  (target ? "?redirect=" + encodeURIComponent(target) : "")
                }
              >
                {create ? "Log in" : "Create an account"}
              </Link>
            )}
          </p>
          {create && (
            <p className="w-auth-legal">
              By continuing you agree to our <Link href="/terms">Terms</Link>{" "}
              and <Link href="/privacy">Privacy Policy</Link>.
            </p>
          )}
        </>
      )}
    </form>
  );
}
