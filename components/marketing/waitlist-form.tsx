"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useAction } from "convex/react";
import { Building2, Check, Copy, Home, KeyRound, Loader2, PartyPopper, Share2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Turnstile, turnstileEnabled } from "@/components/turnstile";
import { errorMessage } from "@/lib/errors";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";
import { EMAIL_RE, FormField, fieldClass } from "./form-field";

export type WaitlistRole = "guest" | "host" | "both";

export interface WaitlistResult {
  position: number;
  total: number;
  /** Share code derived from the email; used as ?ref= on the share link. */
  refCode: string;
}

type JoinArgs = {
  email: string;
  name?: string;
  role: WaitlistRole;
  city?: string;
  source?: string;
  referredBy?: string;
  turnstileToken?: string;
};
type Join = (args: JoinArgs) => Promise<{ position: number; total: number }>;

const ROLES: { value: WaitlistRole; label: string; body: string; icon: typeof Home }[] = [
  { value: "guest", label: "Looking for a place", body: "Monthly stays", icon: KeyRound },
  { value: "host", label: "I'm a host", body: "I rent a furnished home", icon: Building2 },
  { value: "both", label: "Both", body: "I travel and I host", icon: Home },
];

/** Stable, non-reversible share code for a waitlist email (first 10 hex chars of SHA-256). */
async function refCodeFor(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
    return Array.from(new Uint8Array(digest))
      .slice(0, 5)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    let h = 0;
    for (let i = 0; i < normalized.length; i++) h = (h * 31 + normalized.charCodeAt(i)) >>> 0;
    return h.toString(16).padStart(8, "0");
  }
}

const noopSubscribe = () => () => {};

const cleanParam = (v?: string | null) => {
  const s = (v ?? "").trim().slice(0, 64);
  return /^[\w.-]+$/.test(s) ? s : undefined;
};

/**
 * Waitlist signup: role, email, optional name and city, Turnstile.
 * Calls api.waitlist.join; on success shows position and a share link.
 */
export function WaitlistForm(props: {
  refParam?: string;
  sourceParam?: string;
  defaultRole?: WaitlistRole;
  join?: Join;
  initialResult?: WaitlistResult;
  className?: string;
}) {
  return props.join ? <WaitlistInner {...props} join={props.join} /> : <ConvexWaitlist {...props} />;
}

function ConvexWaitlist(props: Parameters<typeof WaitlistForm>[0]) {
  const join = useAction(api.waitlist.join);
  return <WaitlistInner {...props} join={join} />;
}

function WaitlistInner({
  refParam,
  sourceParam,
  defaultRole = "guest",
  join,
  initialResult,
  className,
}: Parameters<typeof WaitlistForm>[0] & { join: Join }) {
  const uid = useId();
  const [role, setRole] = useState<WaitlistRole>(defaultRole);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [errors, setErrors] = useState<{ email?: string; form?: string }>({});
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<WaitlistResult | null>(initialResult ?? null);
  const [token, setToken] = useState<string | null>(null);
  const [tsKey, setTsKey] = useState(0);
  const onToken = useCallback((t: string | null) => setToken(t), []);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (new FormData(e.currentTarget).get("company_website")) return;
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setErrors({ email: value ? "Enter a valid email address." : "Email is required." });
      document.getElementById(`${uid}-email`)?.focus();
      return;
    }
    if (turnstileEnabled && !token) {
      setErrors({ form: "Please wait a moment while we verify you are human, then try again." });
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const res = await join({
        email: value,
        role,
        name: name.trim() || undefined,
        city: city.trim() || undefined,
        source: cleanParam(sourceParam),
        referredBy: cleanParam(refParam),
        turnstileToken: token ?? undefined,
      });
      setResult({ ...res, refCode: await refCodeFor(value) });
    } catch (err) {
      const msg = errorMessage(err);
      const rateLimited = /too many requests/i.test(msg);
      const friendly = rateLimited ? "You've tried a few times in a short window. Please wait a few minutes and try again." : msg;
      setErrors({ form: friendly });
      toast.error(friendly);
      setToken(null);
      setTsKey((k) => k + 1);
    } finally {
      setPending(false);
    }
  };

  if (result) return <WaitlistSuccess result={result} role={role} className={className} autoFocus={!initialResult} />;

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className={cn("relative rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7", className)}
    >
      <fieldset>
        <legend className="text-sm font-medium text-foreground">I am joining as</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {ROLES.map((r, i) => {
            const active = role === r.value;
            return (
              <label
                key={r.value}
                style={{ ["--i" as string]: i }}
                className={cn(
                  "chip-in press relative flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors duration-fast ease-standard has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
                  active ? "border-primary bg-primary/[0.04]" : "border-border bg-background hover:bg-muted/60"
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  checked={active}
                  onChange={() => setRole(r.value)}
                  className="sr-only"
                />
                <span
                  className={cn(
                    "pop mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    active ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"
                  )}
                  data-active={active}
                >
                  <r.icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">{r.label}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{r.body}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <FormField id={`${uid}-email`} label="Email" required error={errors.email} className="sm:col-span-2">
          {(aria) => (
            <Input
              {...aria}
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              maxLength={254}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors({});
              }}
              className={fieldClass}
            />
          )}
        </FormField>
        <FormField id={`${uid}-name`} label="Name" optional>
          {(aria) => (
            <Input {...aria} autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
          )}
        </FormField>
        <FormField
          id={`${uid}-city`}
          label={role === "host" ? "Property city" : "Destination city"}
          optional
        >
          {(aria) => (
            <Input
              {...aria}
              autoComplete="address-level2"
              placeholder="City, state"
              maxLength={100}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={fieldClass}
            />
          )}
        </FormField>
      </div>

      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="company_website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <Turnstile key={tsKey} onToken={onToken} className="mt-4" />

      {errors.form ? (
        <p role="alert" className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errors.form}
        </p>
      ) : null}

      <Button type="submit" size="lg" disabled={pending} className="press mt-6 h-12 w-full text-[15px]">
        {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
        {pending ? "Joining…" : "Get early access"}
      </Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        We will only email you about your invite and launch news. See our{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}

/** Success state: position, share link and next steps. Presentational. */
export function WaitlistSuccess({
  result,
  role,
  className,
  autoFocus = true,
}: {
  result: WaitlistResult;
  role: WaitlistRole;
  className?: string;
  /** Move focus to the heading on mount (the form it replaces had focus). Off in the dev gallery. */
  autoFocus?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (autoFocus) headingRef.current?.focus();
  }, [autoFocus]);
  const canShare = useSyncExternalStore(noopSubscribe, () => "share" in navigator, () => false);
  // window origin on the client: lib/site reads env dynamically, which is not inlined into client bundles.
  const origin = useSyncExternalStore(noopSubscribe, () => window.location.origin, () => SITE.url);
  const shareUrl = `${origin}/waitlist?ref=${encodeURIComponent(result.refCode)}`;
  const capped = result.position > 5000;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select the link and copy it manually.");
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: document.title, text: "Join me on the waitlist for furnished monthly stays", url: shareUrl });
    } catch {
      /* user dismissed */
    }
  };

  return (
    <div className={cn("rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8", className)}>
      <span className="chip-in mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success/10 text-success">
        <PartyPopper className="h-7 w-7" aria-hidden />
      </span>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="chip-in mt-5 text-2xl font-semibold tracking-tight text-foreground focus:outline-none"
        style={{ ["--i" as string]: 1 }}
      >
        You&apos;re on the list
      </h2>
      <p className="chip-in mt-2 text-muted-foreground" style={{ ["--i" as string]: 2 }}>
        {role === "host"
          ? "We'll email you when host onboarding opens in your area."
          : "We'll email you as soon as your invite is ready."}
      </p>
      <div className="chip-in mx-auto mt-6 inline-flex flex-col items-center rounded-xl bg-muted px-8 py-4" style={{ ["--i" as string]: 3 }}>
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Your place in line</span>
        <span className="mt-1 text-4xl font-semibold tabular-nums tracking-tight text-foreground">
          #{capped ? "5,000+" : result.position.toLocaleString("en-US")}
        </span>
      </div>

      <div className="chip-in mt-8 text-left" style={{ ["--i" as string]: 4 }}>
        <p className="text-sm font-medium text-foreground">Share your link</p>
        <p className="mt-1 text-xs text-muted-foreground">Know someone who needs a furnished place, or has one to rent? Send them your link.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="waitlist-share-url" className="sr-only">
            Your share link
          </label>
          <Input
            id="waitlist-share-url"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="h-11 flex-1 font-mono text-xs"
          />
          <Button type="button" variant="outline" onClick={copy} className="press h-11">
            {copied ? <Check className="mr-2 h-4 w-4 text-success" aria-hidden /> : <Copy className="mr-2 h-4 w-4" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </Button>
          {canShare ? (
            <Button type="button" variant="outline" onClick={share} className="press h-11">
              <Share2 className="mr-2 h-4 w-4" aria-hidden />
              Share
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
