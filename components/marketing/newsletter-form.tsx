"use client";

import { useCallback, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAction } from "convex/react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Turnstile, turnstileEnabled } from "@/components/turnstile";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { EMAIL_RE } from "./form-field";

type Submit = (email: string, turnstileToken?: string) => Promise<unknown>;

/**
 * Email-only newsletter signup posting to api.inbound.submit (kind "newsletter").
 * Signups are deduped server-side. `submit` can be injected (dev gallery).
 */
export function NewsletterForm({
  source,
  tone = "light",
  submit,
  initialSubmitted = false,
  className,
}: {
  /** Where the signup happened, stored in meta (e.g. "blog", "resources"). */
  source: string;
  tone?: "light" | "dark";
  submit?: Submit;
  initialSubmitted?: boolean;
  className?: string;
}) {
  return submit ? (
    <NewsletterInner source={source} tone={tone} submit={submit} initialSubmitted={initialSubmitted} className={className} />
  ) : (
    <ConvexNewsletter source={source} tone={tone} initialSubmitted={initialSubmitted} className={className} />
  );
}

function ConvexNewsletter(props: { source: string; tone: "light" | "dark"; initialSubmitted: boolean; className?: string }) {
  const action = useAction(api.inbound.submit);
  const submit = useCallback<Submit>(
    (email, turnstileToken) => action({ kind: "newsletter", email, meta: { source: props.source }, turnstileToken }),
    [action, props.source]
  );
  return <NewsletterInner {...props} submit={submit} />;
}

function NewsletterInner({
  tone,
  submit,
  initialSubmitted,
  className,
}: {
  source: string;
  tone: "light" | "dark";
  submit: Submit;
  initialSubmitted: boolean;
  className?: string;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(initialSubmitted);
  const [token, setToken] = useState<string | null>(null);
  const [tsKey, setTsKey] = useState(0);
  const onToken = useCallback((t: string | null) => setToken(t), []);
  const dark = tone === "dark";

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setError("Enter a valid email address.");
      return;
    }
    if (turnstileEnabled && !token) {
      setError("Verifying you are human. Try again in a moment.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      await submit(value, token ?? undefined);
      setDone(true);
      toast.success("You're subscribed");
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      toast.error(msg);
      setToken(null);
      setTsKey((k) => k + 1);
    } finally {
      setPending(false);
    }
  };

  if (done) {
    return (
      <p
        role="status"
        className={cn(
          "chip-in inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium",
          dark ? "bg-primary-foreground/10 text-primary-foreground" : "bg-success/10 text-foreground",
          className
        )}
      >
        <CheckCircle2 className={cn("h-4 w-4", dark ? "text-primary-foreground" : "text-success")} aria-hidden />
        Thanks. You will hear from us when there is something worth reading.
      </p>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className={cn("w-full max-w-md", className)}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={`${id}-email`} className="sr-only">
          Email address
        </label>
        <Input
          id={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          maxLength={254}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "h-11 flex-1",
            dark && "border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground placeholder:text-primary-foreground/60"
          )}
        />
        <Button
          type="submit"
          disabled={pending}
          className={cn("press h-11 shrink-0", dark && "bg-primary-foreground text-primary hover:bg-primary-foreground/90")}
        >
          {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
          Subscribe
        </Button>
      </div>
      <Turnstile key={tsKey} onToken={onToken} className="mt-2" />
      {error ? (
        <p id={`${id}-error`} role="alert" className={cn("mt-2 text-xs font-medium", dark ? "text-primary-foreground" : "text-destructive")}>
          {error}
        </p>
      ) : (
        <p className={cn("mt-2 text-xs", dark ? "text-primary-foreground/70" : "text-muted-foreground")}>
          Occasional email. Unsubscribe anytime. See our{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </p>
      )}
    </form>
  );
}
