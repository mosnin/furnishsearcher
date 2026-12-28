"use client";

import Link from "next/link";
import { useAction } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { Turnstile, turnstileEnabled } from "@/components/turnstile";
import { NumberPop } from "@/components/public-experience/motion";
import { errorMessage } from "@/lib/errors";

type Role = "guest" | "host" | "both";

const ROLES: { value: Role; label: string }[] = [
  { value: "guest", label: "Traveler" },
  { value: "host", label: "Property owner" },
  { value: "both", label: "Both" },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Waitlist sign-up through E's `waitlist.join` action, with Turnstile when it is configured. */
export function WaitlistForm() {
  const join = useAction(api.waitlist.join);
  const [role, setRole] = useState<Role>("guest");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [result, setResult] = useState<{ position: number; total: number } | null>(null);

  const waitingForCheck = turnstileEnabled && !token;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!EMAIL.test(email.trim())) {
      setEmailError("Enter a valid email address.");
      return;
    }
    setEmailError(null);
    if (waitingForCheck) {
      setError("Complete the security check, then try again.");
      return;
    }
    setSubmitting(true);
    try {
      const joined = await join({
        email: email.trim(),
        role,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(token ? { turnstileToken: token } : {}),
      });
      setResult(joined);
    } catch (caught) {
      setError(errorMessage(caught, "Could not add you to the waitlist. Please try again."));
    } finally {
      setSubmitting(false);
      // A Turnstile token is single use.
      if (turnstileEnabled) setResetKey((key) => key + 1);
    }
  }

  if (result) {
    return (
      <section className="w-form-panel w-form-done w-waitlist-done" role="status">
        <h2>You are on the list</h2>
        <p>
          You are number <NumberPop value={result.position} /> of <NumberPop value={result.total} /> on the Getaway
          waitlist. We will write to {email.trim()}.
        </p>
        <div className="public-content-actions">
          <Link className="w-black-button" href="/search">
            Browse rentals
          </Link>
          <Link className="w-outline-button" href="/list-your-property">
            For property owners
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form className="w-form w-form-panel" onSubmit={submit} noValidate aria-describedby={error ? "waitlist-error" : undefined}>
      <fieldset className="ds-field w-waitlist-roles">
        <legend>I am joining as</legend>
        <div className="w-segmented" role="group" aria-label="I am joining as">
          {ROLES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={role === option.value}
              onClick={() => setRole(option.value)}
              disabled={submitting}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="w-form-row">
        <label className="ds-field">
          <span>Email</span>
          <input
            className="ds-input"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            value={email}
            disabled={submitting}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "waitlist-email-error" : undefined}
            onChange={(event) => {
              setEmail(event.target.value);
              if (emailError) setEmailError(null);
            }}
          />
          {emailError && (
            <span id="waitlist-email-error" className="w-form-error">
              {emailError}
            </span>
          )}
        </label>
        <label className="ds-field">
          <span>
            Name <small>(optional)</small>
          </span>
          <input
            className="ds-input"
            type="text"
            autoComplete="name"
            maxLength={100}
            value={name}
            disabled={submitting}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      </div>
      <Turnstile onToken={setToken} resetKey={resetKey} />
      {error && (
        <p id="waitlist-error" className="w-form-error" role="alert">
          {error}
        </p>
      )}
      <button className="w-black-button" type="submit" disabled={submitting || waitingForCheck}>
        {submitting ? "Joining…" : "Join the waitlist"}
      </button>
      <p className="w-form-hint">
        We use your email only for Getaway updates. Read the <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </form>
  );
}
