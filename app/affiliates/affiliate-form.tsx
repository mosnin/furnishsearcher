"use client";

import Link from "next/link";
import { useMutation } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { errorMessage } from "@/lib/errors";

export default function AffiliateForm() {
  const [form, setForm] = useState({ name: "", email: "", website: "", promotion: "" });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const submitContact = useMutation(api.support.submitContact);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.promotion.trim()) {
      toast.error("Fill in your name, email and partnership idea.");
      return;
    }
    setSubmitting(true);
    try {
      const reference = await submitContact({
        name: form.name.trim(),
        email: form.email.trim(),
        subject: "Partnership",
        message: `Partnership inquiry\nWebsite: ${form.website.trim() || "Not provided"}\n\n${form.promotion.trim()}`,
      });
      setSubmitted(reference);
      toast.success("Your partnership inquiry has been saved.");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save your inquiry. Please try again."));
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="w-form-panel w-form-done" role="status">
        <h3>Partnership inquiry saved</h3>
        <p>
          Thanks, {form.name}. Keep this reference: <strong>{submitted}</strong>. If you submitted while signed in, you
          can follow your case and replies in your account.
        </p>
        <Link className="w-outline-button" href="/dashboard/support">
          View support cases
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="w-form w-form-panel">
      <div className="w-form-row">
        <label className="ds-field">
          <span>Full name</span>
          <input className="ds-input" name="name" type="text" autoComplete="name" maxLength={100} disabled={submitting} required value={form.name} onChange={handleChange} />
        </label>
        <label className="ds-field">
          <span>Email address</span>
          <input className="ds-input" name="email" type="email" autoComplete="email" maxLength={254} disabled={submitting} required value={form.email} onChange={handleChange} />
        </label>
      </div>
      <label className="ds-field">
        <span>
          Website or social profile <small>(optional)</small>
        </span>
        <input className="ds-input" name="website" type="url" maxLength={500} disabled={submitting} value={form.website} onChange={handleChange} placeholder="https://" />
      </label>
      <label className="ds-field">
        <span>Your partnership idea</span>
        <textarea className="ds-input" name="promotion" minLength={10} maxLength={3800} disabled={submitting} required rows={5} value={form.promotion} onChange={handleChange} placeholder="Tell us about the collaboration you have in mind." />
      </label>
      <button type="submit" disabled={submitting} className="w-black-button">
        {submitting ? "Sending…" : "Send partnership inquiry"}
      </button>
      <p className="w-form-hint">
        Read our <Link href="/terms">Terms of Service</Link> and <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </form>
  );
}
