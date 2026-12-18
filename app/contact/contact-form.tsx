"use client";

import Link from "next/link";
import { useState } from "react";
import { useAction } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import { Turnstile, turnstileEnabled } from "@/components/turnstile";

/** Values the server accepts (convex/support.ts), with sentence-case labels. */
const SUBJECTS = [
  ["General Inquiry", "General question"],
  ["Report a Listing", "Report a listing"],
  ["Landlord Support", "Property owner support"],
  ["Technical Issue", "Technical issue"],
  ["Partnership", "Partnership"],
] as const;

type FormState = { name: string; email: string; subject: string; message: string };
type Errors = Partial<Record<keyof FormState, string>>;

const INITIAL_FORM: FormState = { name: "", email: "", subject: "", message: "" };

export default function ContactForm() {
  const sendContact = useAction(api.support.submitContactVerified);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const waitingForCheck = turnstileEnabled && !token;
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);

  const validate = () => {
    const next: Errors = {};
    if (!form.name.trim()) next.name = "Enter your name.";
    if (!form.email.trim()) next.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (!form.subject) next.subject = "Choose a subject.";
    if (form.message.trim().length < 10) next.message = "Write at least 10 characters.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name as keyof FormState]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    if (waitingForCheck) {
      toast.error("Complete the security check, then try again.");
      return;
    }
    setSubmitting(true);
    try {
      const caseId = await sendContact({
        name: form.name.trim(),
        email: form.email.trim(),
        subject: form.subject,
        message: form.message.trim(),
        ...(token ? { turnstileToken: token } : {}),
      });
      setSubmitted(caseId);
      toast.success("Your support case has been saved.");
    } catch (error) {
      toast.error(errorMessage(error, "Unable to save your case. Please try again."));
    } finally {
      setSubmitting(false);
      // A Turnstile token is single use.
      if (turnstileEnabled) setResetKey((key) => key + 1);
    }
  };

  if (submitted) {
    return (
      <div className="w-form-done" role="status">
        <h3>Case received</h3>
        <p>
          Your case is saved for staff review. Keep this reference: <strong>{submitted}</strong>
        </p>
        <div className="public-content-actions">
          <Link className="w-black-button" href="/dashboard/support">
            View your cases
          </Link>
          <button
            type="button"
            className="w-outline-button"
            onClick={() => {
              setSubmitted(null);
              setForm(INITIAL_FORM);
            }}
          >
            Send another message
          </button>
        </div>
      </div>
    );
  }

  const field = (name: keyof FormState) => ({
    name,
    value: form[name],
    onChange: handleChange,
    disabled: submitting,
    "aria-invalid": errors[name] ? (true as const) : undefined,
    "aria-describedby": errors[name] ? `contact-${name}-error` : undefined,
  });
  const error = (name: keyof FormState) =>
    errors[name] ? (
      <span id={`contact-${name}-error`} className="w-form-error">
        {errors[name]}
      </span>
    ) : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="w-form">
      <div className="w-form-row">
        <label className="ds-field">
          <span>Name</span>
          <input className="ds-input" type="text" maxLength={100} autoComplete="name" {...field("name")} />
          {error("name")}
        </label>
        <label className="ds-field">
          <span>Email</span>
          <input className="ds-input" type="email" maxLength={254} autoComplete="email" {...field("email")} />
          {error("email")}
        </label>
      </div>
      <label className="ds-field">
        <span>Subject</span>
        <select className="ds-input" {...field("subject")}>
          <option value="" disabled>
            Choose a subject
          </option>
          {SUBJECTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {error("subject")}
      </label>
      <label className="ds-field">
        <span>Message</span>
        <textarea className="ds-input" maxLength={5000} rows={6} placeholder="Tell us how we can help" {...field("message")} />
        {error("message")}
      </label>
      <Turnstile onToken={setToken} resetKey={resetKey} />
      <button type="submit" disabled={submitting || waitingForCheck} className="w-black-button">
        {submitting ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
