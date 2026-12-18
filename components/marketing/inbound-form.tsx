"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useAction } from "convex/react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Turnstile, turnstileEnabled } from "@/components/turnstile";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { EMAIL_RE, FormField, fieldClass } from "./form-field";

export type InboundKind = "contact" | "affiliate" | "press";

export interface InboundField {
  /** name/email/subject/message map to the inbound record; anything else is stored in `meta`. */
  name: string;
  label: string;
  type?: "text" | "email" | "url" | "textarea" | "select";
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
  options?: { value: string; label: string }[];
  hint?: string;
  /** Spans both columns on wide screens. */
  wide?: boolean;
}

const CORE = new Set(["name", "email", "subject", "message"]);
const MAX = { name: 100, subject: 200, message: 5000 } as Record<string, number>;

export type InboundSubmit = (payload: {
  kind: InboundKind;
  name?: string;
  email: string;
  subject?: string;
  message?: string;
  meta?: Record<string, string>;
  turnstileToken?: string;
}) => Promise<unknown>;

/**
 * Generic intake form backed by api.inbound.submit (contact, affiliate, press,
 * stories). Client validation with ARIA wiring, a honeypot, Turnstile and a
 * success state. `submit` can be injected (dev gallery) to avoid backend calls.
 */
export function InboundForm(props: {
  kind: InboundKind;
  fields: InboundField[];
  submitLabel?: string;
  successTitle: string;
  successBody: string;
  /** Extra fixed meta merged into the submission (e.g. { topic: "story" }). */
  extraMeta?: Record<string, string>;
  /** Subject used when the field set has no subject field (e.g. stories), so triage emails are labelled. */
  defaultSubject?: string;
  submit?: InboundSubmit;
  initialSubmitted?: boolean;
  className?: string;
}) {
  return props.submit ? <InboundFormInner {...props} submit={props.submit} /> : <ConvexInboundForm {...props} />;
}

function ConvexInboundForm(props: Parameters<typeof InboundForm>[0]) {
  const action = useAction(api.inbound.submit);
  const submit = useCallback<InboundSubmit>((p) => action(p), [action]);
  return <InboundFormInner {...props} submit={submit} />;
}

function InboundFormInner({
  kind,
  fields,
  submitLabel = "Send",
  successTitle,
  successBody,
  extraMeta,
  defaultSubject,
  submit,
  initialSubmitted = false,
  className,
}: Parameters<typeof InboundForm>[0] & { submit: InboundSubmit }) {
  const uid = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [token, setToken] = useState<string | null>(null);
  const [tsKey, setTsKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(initialSubmitted);
  const [formError, setFormError] = useState<string | null>(null);
  const onToken = useCallback((t: string | null) => setToken(t), []);
  const successRef = useRef<HTMLHeadingElement>(null);
  const focusSuccess = useRef(false);
  useEffect(() => {
    if (done && focusSuccess.current) {
      focusSuccess.current = false;
      successRef.current?.focus();
    }
  }, [done]);

  const set = (name: string, value: string) => {
    setValues((v) => ({ ...v, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: "" }));
  };

  const validate = () => {
    const next: Record<string, string> = {};
    for (const f of fields) {
      const value = (values[f.name] ?? "").trim();
      if (f.required && !value) next[f.name] = `${f.label} is required.`;
      else if (f.type === "email" && value && !EMAIL_RE.test(value)) next[f.name] = "Enter a valid email address.";
      else if (f.type === "url" && value && !/^https?:\/\/\S+\.\S+/.test(value)) next[f.name] = "Enter a full URL starting with https://";
      else if (value.length > (f.maxLength ?? MAX[f.name] ?? 500)) next[f.name] = `${f.label} is too long.`;
    }
    setErrors(next);
    return fields.find((f) => next[f.name]);
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const data = new FormData(e.currentTarget);
    if (data.get("company_website")) {
      // Honeypot filled: pretend success without sending.
      setDone(true);
      return;
    }
    const firstInvalid = validate();
    if (firstInvalid) {
      document.getElementById(`${uid}-${firstInvalid.name}`)?.focus();
      return;
    }
    if (turnstileEnabled && !token) {
      setFormError("Please wait a moment while we verify you are human, then try again.");
      return;
    }
    const meta: Record<string, string> = { ...extraMeta };
    const core: Record<string, string | undefined> = {};
    for (const f of fields) {
      const value = (values[f.name] ?? "").trim();
      if (!value) continue;
      if (CORE.has(f.name)) core[f.name] = value;
      else meta[f.name] = value;
    }
    setPending(true);
    try {
      await submit({
        kind,
        name: core.name,
        email: core.email ?? "",
        subject: core.subject ?? defaultSubject,
        message: core.message,
        meta: Object.keys(meta).length ? meta : undefined,
        turnstileToken: token ?? undefined,
      });
      focusSuccess.current = true;
      setDone(true);
      toast.success(successTitle);
    } catch (err) {
      const msg = errorMessage(err);
      setFormError(msg);
      toast.error(msg);
      setToken(null);
      setTsKey((k) => k + 1);
    } finally {
      setPending(false);
    }
  };

  if (done) {
    return (
      <div
        role="status"
        className={cn("chip-in rounded-xl border border-border bg-card p-8 text-center shadow-sm", className)}
      >
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">
          <CheckCircle2 className="h-6 w-6" aria-hidden />
        </span>
        <h3 ref={successRef} tabIndex={-1} className="mt-4 text-lg font-semibold text-foreground focus:outline-none">
          {successTitle}
        </h3>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">{successBody}</p>
        <Button
          variant="outline"
          className="press mt-6 h-11 sm:h-10"
          onClick={() => {
            setValues({});
            setDone(false);
          }}
        >
          Send another
        </Button>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className={cn("relative rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6", className)}
      aria-describedby={formError ? `${uid}-form-error` : undefined}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => {
          const id = `${uid}-${f.name}`;
          const wide = f.wide || f.type === "textarea";
          return (
            <FormField
              key={f.name}
              id={id}
              label={f.label}
              required={f.required}
              optional={!f.required}
              hint={f.hint}
              error={errors[f.name] || undefined}
              className={wide ? "sm:col-span-2" : undefined}
            >
              {(aria) =>
                f.type === "textarea" ? (
                  <Textarea
                    {...aria}
                    name={f.name}
                    rows={6}
                    maxLength={f.maxLength ?? MAX[f.name] ?? 5000}
                    placeholder={f.placeholder}
                    value={values[f.name] ?? ""}
                    onChange={(e) => set(f.name, e.target.value)}
                    className="aria-[invalid=true]:border-destructive"
                  />
                ) : f.type === "select" ? (
                  <select
                    {...aria}
                    name={f.name}
                    value={values[f.name] ?? ""}
                    onChange={(e) => set(f.name, e.target.value)}
                    className={cn(
                      "flex w-full rounded-xl border border-input bg-background px-3 text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                      fieldClass
                    )}
                  >
                    <option value="">Select…</option>
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    {...aria}
                    name={f.name}
                    type={f.type ?? "text"}
                    inputMode={f.type === "email" ? "email" : f.type === "url" ? "url" : undefined}
                    autoComplete={f.autoComplete}
                    maxLength={f.maxLength ?? MAX[f.name] ?? 500}
                    placeholder={f.placeholder}
                    value={values[f.name] ?? ""}
                    onChange={(e) => set(f.name, e.target.value)}
                    className={fieldClass}
                  />
                )
              }
            </FormField>
          );
        })}
      </div>
      {/* Honeypot: hidden from people and assistive tech. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="company_website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <Turnstile key={tsKey} onToken={onToken} className="mt-4" />
      {formError ? (
        <p id={`${uid}-form-error`} role="alert" className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          <span className="text-destructive" aria-hidden>*</span> Required
        </p>
        <Button type="submit" disabled={pending} className="press h-11 w-full sm:h-10 sm:w-auto">
          {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
          {pending ? "Sending…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
