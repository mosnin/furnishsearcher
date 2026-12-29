"use client";

import { confirmTouch } from "@/components/touch-feedback";
import Link from "next/link";
import { useAction } from "convex/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle } from "@/components/icons";
import { api } from "@/convex/_generated/api";
import { Turnstile, turnstileEnabled } from "@/components/turnstile";
import { errorMessage } from "@/lib/errors";

const roles = [
  { value: "guest", label: "Traveler" },
  { value: "host", label: "Owner" },
  { value: "both", label: "Both" },
] as const;
type Role = (typeof roles)[number]["value"];

export function WaitlistForm({ source = "direct" }: { source?: string }) {
  const join = useAction(api.waitlist.join);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [joined, setJoined] = useState<{ role: Role; email: string }>();
  const emailField = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  const waitingForCheck = turnstileEnabled && !token;

  useEffect(() => setReady(true), []);
  useEffect(() => {
    if (joined) confirmation.current?.focus();
  }, [joined]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !ready || waitingForCheck) return;
    const values = new FormData(event.currentTarget);
    const text = (key: string) => String(values.get(key) ?? "").trim();
    const email = text("email");
    const name = text("name");
    const city = text("city");
    const role = roles.find((option) => option.value === values.get("role"))?.value ?? "guest";
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !emailField.current?.validity.valid) {
      setEmailError("Enter a valid email address.");
      emailField.current?.focus();
      return;
    }

    setEmailError("");
    pending.current = true;
    setSubmitting(true);
    try {
      await join({
        email, role, source,
        ...(name ? { name } : {}),
        ...(city ? { city } : {}),
        ...(token ? { turnstileToken: token } : {}),
      });
      confirmTouch();
      setJoined({ role, email });
    } catch (caught) {
      setError(errorMessage(caught, "We couldn’t save your details. Please try again."));
    } finally {
      pending.current = false;
      setSubmitting(false);
      if (turnstileEnabled) {
        setToken(null);
        setResetKey((key) => key + 1);
      }
    }
  }

  if (joined) {
    const owner = joined.role === "host";
    return (
      <div role="status" className="waitlist-done">
        <CheckCircle size={54} aria-hidden />
        <h1 ref={confirmation} tabIndex={-1}>You’re on the list</h1>
        <p>We’ll use <strong>{joined.email}</strong> for Getaway updates.</p>
        <Link className="waitlist-action" href={owner ? "/list-your-property" : "/search"}>
          {owner ? "Explore owner tools" : "Browse homes"}
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1>Join the waitlist</h1>
      <p>Be first to hear when Getaway opens in your city.</p>
      <form onSubmit={submit} method="post" noValidate aria-busy={submitting}>
        <fieldset disabled={submitting} className="waitlist-interest">
          <legend>I’m joining as</legend>
          <div>
            {roles.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name="role" value={value} defaultChecked={value === "guest"} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="waitlist-field">
          <span>Email</span>
          <input type="email" className="ds-input" name="email" required ref={emailField}
            autoComplete="email" inputMode="email" placeholder="you@example.com" maxLength={254}
            disabled={submitting} aria-invalid={!!emailError}
            aria-describedby={emailError ? "wl-email-error" : undefined}
            onInput={() => { if (emailError) setEmailError(""); }} />
        </label>
        {emailError && <p className="waitlist-error" id="wl-email-error" role="alert">{emailError}</p>}
        <div className="waitlist-extra">
          <label className="waitlist-field">
            <span>Name <small>(optional)</small></span>
            <input className="ds-input" type="text" name="name" autoComplete="name" maxLength={100} disabled={submitting} />
          </label>
          <label className="waitlist-field">
            <span>City <small>(optional)</small></span>
            <input className="ds-input" type="text" name="city" autoComplete="address-level2" maxLength={100} disabled={submitting} />
          </label>
        </div>
        <Turnstile onToken={setToken} resetKey={resetKey} />
        {error && <p className="waitlist-error" role="alert">{error}</p>}
        <button className="waitlist-action" type="submit" disabled={!ready || submitting || waitingForCheck}>
          {submitting ? "Joining…" : "Join the waitlist"}
        </button>
        <p className="waitlist-privacy">
          By joining, you agree to receive Getaway emails. <Link href="/privacy">Privacy Policy</Link>
        </p>
      </form>
    </>
  );
}
