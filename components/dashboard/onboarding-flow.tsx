"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { ArrowLeft, ArrowRight, Building2, Check, Loader2, Plane, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, controlClass } from "@/components/listing-form/field";
import { STATE_OPTIONS } from "@/components/listing-form/schema";
import { WordReveal } from "@/components/motion";
import { SITE } from "@/lib/site";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { FinishingSetup } from "./states";
import { cardClass } from "./ui";

export type OnboardRole = "tenant" | "landlord";

export interface OnboardingBasics {
  firstName: string;
  lastName: string;
  city: string;
  state: string;
  occupation: string;
  phone: string;
  bio: string;
}

const ROLES: { id: OnboardRole; title: string; body: string; icon: typeof Plane }[] = [
  {
    id: "tenant",
    title: "I'm looking for a place",
    body: "Travel nurses, relocations, remote work, insurance stays. Search furnished monthly rentals and request to book.",
    icon: Plane,
  },
  {
    id: "landlord",
    title: "I want to host",
    body: "List a furnished home for stays of a month or more. Set your own terms and approve every guest.",
    icon: Building2,
  },
];

export function RoleStep({ value, onChange }: { value: OnboardRole | null; onChange: (r: OnboardRole) => void }) {
  return (
    <div role="radiogroup" aria-label="How will you use the site?" className="grid gap-3 sm:grid-cols-2">
      {ROLES.map((r) => {
        const on = value === r.id;
        const Icon = r.icon;
        return (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(r.id)}
            className={cn(
              cardClass,
              "press lift flex flex-col items-start gap-3 p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on && "border-primary ring-1 ring-primary"
            )}
          >
            <span className="flex w-full items-center justify-between">
              <span className={cn("flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-fast", on ? "bg-primary text-primary-foreground" : "bg-secondary text-primary")}>
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full border transition-colors duration-fast",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-border"
                )}
                aria-hidden
              >
                {on && <Check className="h-3.5 w-3.5" />}
              </span>
            </span>
            <span className="text-[15px] font-semibold text-foreground">{r.title}</span>
            <span className="text-sm text-muted-foreground">{r.body}</span>
          </button>
        );
      })}
    </div>
  );
}

export function BasicsStep({
  role,
  value,
  onChange,
  errors,
}: {
  role: OnboardRole;
  value: OnboardingBasics;
  onChange: (v: OnboardingBasics) => void;
  errors: Partial<Record<keyof OnboardingBasics, string>>;
}) {
  const set = (k: keyof OnboardingBasics) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="ob-first" label="First name" error={errors.firstName}>
        {(aria) => <Input {...aria} value={value.firstName} onChange={set("firstName")} autoComplete="given-name" maxLength={60} className={controlClass} />}
      </Field>
      <Field id="ob-last" label="Last name" optional>
        {(aria) => <Input {...aria} value={value.lastName} onChange={set("lastName")} autoComplete="family-name" maxLength={60} className={controlClass} />}
      </Field>
      <Field id="ob-city" label={role === "landlord" ? "Where you live" : "Home city"} optional>
        {(aria) => <Input {...aria} value={value.city} onChange={set("city")} autoComplete="address-level2" maxLength={80} className={controlClass} />}
      </Field>
      <Field id="ob-state" label="State" optional>
        {(aria) => (
          <Select value={value.state || undefined} onValueChange={(s) => onChange({ ...value, state: s })}>
            <SelectTrigger {...aria} className={controlClass}>
              <SelectValue placeholder="Choose a state" />
            </SelectTrigger>
            <SelectContent>
              {STATE_OPTIONS.map((s) => (
                <SelectItem key={s.code} value={s.code}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field id="ob-occupation" label="Occupation" optional hint={role === "tenant" ? "Example: Travel nurse (ICU)" : undefined}>
        {(aria) => <Input {...aria} value={value.occupation} onChange={set("occupation")} maxLength={80} className={controlClass} />}
      </Field>
      <Field id="ob-phone" label="Phone" optional hint="Private. Never shown to other members." error={errors.phone}>
        {(aria) => <Input {...aria} type="tel" value={value.phone} onChange={set("phone")} autoComplete="tel" className={controlClass} />}
      </Field>
      <Field id="ob-bio" label="A short intro" optional className="sm:col-span-2" hint="You can edit your profile any time.">
        {(aria) => <Textarea {...aria} value={value.bio} onChange={set("bio")} rows={3} maxLength={1000} />}
      </Field>
    </div>
  );
}

export function HostDone({ name }: { name: string }) {
  return (
    <div className="text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
        <Check className="h-7 w-7" aria-hidden />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">You&apos;re set up to host{name ? `, ${name}` : ""}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Next, create your first listing. It takes about ten minutes, and our team reviews it before it goes live.
      </p>
      <div className="mt-8 flex flex-col items-center justify-center gap-2 sm:flex-row">
        <Button asChild className="press h-11 gap-1.5">
          <Link href="/dashboard/landlord/listings/new">
            <Plus className="h-4 w-4" aria-hidden /> Create your first listing
          </Link>
        </Button>
        <Button asChild variant="ghost" className="press h-11">
          <Link href="/dashboard/landlord">Go to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}

const PHONE = /^\+?[0-9 ()\-.]{7,30}$/;

export function OnboardingFlow() {
  const { user, isAuthenticated, isLoading } = useCurrentUser();
  const complete = useMutation(api.users.completeOnboarding);
  const router = useRouter();
  const [step, setStep] = useState<"role" | "basics" | "done">("role");
  const [role, setRole] = useState<OnboardRole | null>(null);
  const [basics, setBasics] = useState<OnboardingBasics | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof OnboardingBasics, string>>>({});
  const [saving, setSaving] = useState(false);

  if (isLoading || user === undefined) return <FinishingSetup />;
  if (!isAuthenticated) {
    return (
      <div className="flex flex-1 items-center justify-center p-4">
        <Button asChild className="press h-11">
          <Link href="/sign-in?redirect_url=/onboarding">Sign in to continue</Link>
        </Button>
      </div>
    );
  }
  if (user === null) return <FinishingSetup />;

  const current: OnboardingBasics = basics ?? {
    firstName: user.firstName ?? user.name.split(" ")[0] ?? "",
    lastName: user.lastName ?? "",
    city: user.city ?? "",
    state: user.state ?? "",
    occupation: user.occupation ?? "",
    phone: user.phone ?? "",
    bio: user.bio ?? "",
  };
  const effectiveRole: OnboardRole | null = role ?? (user.onboarded && user.role !== "admin" ? user.role : null);

  const submit = async () => {
    const errs: typeof errors = {};
    if (!current.firstName.trim()) errs.firstName = "Enter your first name";
    if (current.phone.trim() && !PHONE.test(current.phone.trim())) errs.phone = "Enter a valid phone number";
    setErrors(errs);
    if (Object.keys(errs).length || !effectiveRole) return;
    setSaving(true);
    try {
      const trim = (s: string) => s.trim() || undefined;
      await complete({
        role: effectiveRole,
        firstName: current.firstName.trim(),
        lastName: trim(current.lastName),
        city: trim(current.city),
        state: trim(current.state),
        occupation: trim(current.occupation),
        phone: trim(current.phone),
        bio: trim(current.bio),
      });
      if (effectiveRole === "landlord") setStep("done");
      else {
        toast.success(`Welcome to ${SITE.name}`);
        router.push("/dashboard/tenant");
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:py-16">
      {step === "done" ? (
        <div className={cn(cardClass, "p-6 sm:p-10")}>
          <HostDone name={current.firstName.trim()} />
        </div>
      ) : (
        <>
          <p className="text-sm font-medium text-muted-foreground">Step {step === "role" ? 1 : 2} of 2</p>
          {step === "role" ? (
            <WordReveal as="h1" text={`Welcome to ${SITE.name}`} className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl" />
          ) : (
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">A little about you</h1>
          )}
          <p className="mt-2 text-sm text-muted-foreground">
            {step === "role"
              ? "How will you use it? You can switch between traveling and hosting any time in Settings."
              : "Hosts and guests see your first name, city, occupation and intro. Your last name and phone stay private."}
          </p>
          <div className="mt-8">
            {step === "role" ? (
              <RoleStep value={effectiveRole} onChange={setRole} />
            ) : (
              <div className={cn(cardClass, "p-4 sm:p-6")}>
                <BasicsStep role={effectiveRole ?? "tenant"} value={current} onChange={setBasics} errors={errors} />
              </div>
            )}
          </div>
          <div className="mt-6 flex items-center justify-between gap-3">
            {step === "basics" ? (
              <Button variant="ghost" className="press h-11 gap-1.5" onClick={() => setStep("role")} disabled={saving}>
                <ArrowLeft className="h-4 w-4" aria-hidden /> Back
              </Button>
            ) : (
              <span />
            )}
            {step === "role" ? (
              <Button className="press h-11 gap-1.5" disabled={!effectiveRole} onClick={() => setStep("basics")}>
                Continue <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            ) : (
              <Button className="press h-11 gap-1.5" disabled={saving} onClick={() => void submit()}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Finish
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
