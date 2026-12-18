"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useConvexAuth, useMutation } from "convex/react";
import { CheckCircle2, Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, controlClass } from "@/components/listing-form/field";
import { STATE_OPTIONS, dateInputToUtc, localTodayInput } from "@/components/listing-form/schema";
import { TOP_CITIES } from "@/lib/cities";
import { normalizeState } from "@/lib/taxonomy";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { cardClass } from "./ui";

const BUDGET_PRESETS = [1500, 2000, 2500, 3000, 4000, 5000];

const schema = z.object({
  city: z.string().trim().min(2, "Enter a city").max(80),
  state: z.string().refine((s) => !!normalizeState(s), "Choose a state"),
  moveIn: z.string().refine((s) => {
    const ms = dateInputToUtc(s);
    return ms !== null && s >= localTodayInput() && ms < Date.now() + 2 * 365 * 86_400_000;
  }, "Pick a date from today up to two years out"),
  duration: z.string().refine((s) => /^\d+$/.test(s) && +s >= 1 && +s <= 24, "Choose a length"),
  maxBudget: z.string().refine((s) => /^\d+$/.test(s) && +s >= 100 && +s <= 100000, "Enter a monthly budget between $100 and $100,000"),
  bedrooms: z.string(),
  petFriendly: z.boolean(),
  description: z.string().max(1000, "Keep it under 1,000 characters"),
});

type Values = z.infer<typeof schema>;

export interface HousingRequestPayload {
  city: string;
  state: string;
  moveInDate: number;
  duration: number;
  maxBudget: number;
  bedrooms: number;
  petFriendly: boolean;
  description: string;
}

/** Presentational request form. `onSubmit` throws on failure (caller toasts). */
export function HousingRequestFormView({ onSubmit }: { onSubmit: (p: HousingRequestPayload) => Promise<void> }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { city: "", state: "", moveIn: "", duration: "3", maxBudget: "", bedrooms: "1", petFriendly: false, description: "" },
  });
  const { register, control, formState, setValue, watch } = form;
  const e = formState.errors;
  const budget = watch("maxBudget");

  const submit = form.handleSubmit(async (v) => {
    await onSubmit({
      city: v.city.trim(),
      state: normalizeState(v.state)!,
      moveInDate: dateInputToUtc(v.moveIn)!,
      duration: Number(v.duration),
      maxBudget: Number(v.maxBudget),
      bedrooms: Number(v.bedrooms),
      petFriendly: v.petFriendly,
      description: v.description.trim(),
    }).catch(() => {});
  });

  return (
    <form onSubmit={submit} noValidate className={cn(cardClass, "grid gap-5 p-4 sm:grid-cols-2 sm:p-6")}>
      <Field id="hr-city" label="City" error={e.city?.message} hint="Any US city, not just the ones listed.">
        {(aria) => (
          <>
            <Input {...aria} {...register("city")} list="hr-city-list" autoComplete="off" className={controlClass} />
            <datalist id="hr-city-list">
              {TOP_CITIES.map((c) => (
                <option key={`${c.name}-${c.stateCode}`} value={c.name} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      <Field id="hr-state" label="State" error={e.state?.message}>
        {(aria) => (
          <Controller
            control={control}
            name="state"
            render={({ field }) => (
              <Select value={field.value || undefined} onValueChange={field.onChange}>
                <SelectTrigger {...aria} className={controlClass} onBlur={field.onBlur}>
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
          />
        )}
      </Field>
      <Field id="hr-movein" label="Move-in date" error={e.moveIn?.message}>
        {(aria) => <Input {...aria} type="date" min={localTodayInput()} {...register("moveIn")} className={controlClass} />}
      </Field>
      <Field id="hr-duration" label="Length of stay" error={e.duration?.message}>
        {(aria) => (
          <Controller
            control={control}
            name="duration"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger {...aria} className={controlClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} month{n === 1 ? "" : "s"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        )}
      </Field>
      <div className="space-y-2 sm:col-span-2">
        <Field id="hr-budget" label="Maximum monthly budget" error={e.maxBudget?.message}>
          {(aria) => (
            <div className="relative sm:max-w-xs">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
              <Input {...aria} {...register("maxBudget")} inputMode="numeric" className={cn(controlClass, "pl-7")} />
            </div>
          )}
        </Field>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Budget presets">
          {BUDGET_PRESETS.map((b, i) => (
            <button
              key={b}
              type="button"
              aria-pressed={budget === String(b)}
              onClick={() => setValue("maxBudget", String(b), { shouldValidate: true, shouldDirty: true })}
              style={{ ["--i" as string]: i }}
              className={cn(
                "chip-in press min-h-[36px] rounded-full border px-3 text-sm transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                budget === String(b) ? "border-primary bg-primary/10 font-medium text-primary" : "border-border hover:bg-accent"
              )}
            >
              ${b.toLocaleString()}
            </button>
          ))}
        </div>
      </div>
      <Field id="hr-beds" label="Bedrooms (minimum)">
        {(aria) => (
          <Controller
            control={control}
            name="bedrooms"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger {...aria} className={controlClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 6 }, (_, i) => i).map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n === 0 ? "Studio" : `${n}+`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        )}
      </Field>
      <Controller
        control={control}
        name="petFriendly"
        render={({ field }) => (
          <label htmlFor="hr-pets" className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 self-end rounded-xl border border-border px-4 py-2.5">
            <span className="text-sm font-medium text-foreground">I&apos;m bringing a pet</span>
            <Switch id="hr-pets" checked={field.value} onCheckedChange={field.onChange} className="pop" data-active={field.value} />
          </label>
        )}
      />
      <Field
        id="hr-desc"
        label="Anything hosts should know"
        optional
        className="sm:col-span-2"
        error={e.description?.message}
        hint="Your assignment, commute, parking needs. Don't include contact details; hosts message you here."
      >
        {(aria) => <Textarea {...aria} {...register("description")} rows={4} maxLength={1000} />}
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" className="press h-11 w-full gap-2 sm:w-auto" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Post request
        </Button>
      </div>
    </form>
  );
}

export function HousingRequestSuccess() {
  return (
    <div className={cn(cardClass, "p-8 text-center")} role="status">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
        <CheckCircle2 className="h-7 w-7" aria-hidden />
      </span>
      <h2 className="text-xl font-semibold text-foreground">Your request is posted</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Hosts with a matching home can message you directly. Replies show up in your inbox, and you can close the request from your dashboard.
      </p>
      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Button asChild className="press h-11">
          <Link href="/dashboard/tenant">Go to dashboard</Link>
        </Button>
        <Button asChild variant="outline" className="press h-11">
          <Link href="/search">Search homes</Link>
        </Button>
      </div>
    </div>
  );
}

export function HousingRequestForm() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const create = useMutation(api.housingRequests.create);
  const [done, setDone] = useState(false);

  if (isLoading) return <Skeleton className="h-[520px] rounded-xl" />;
  if (!isAuthenticated) {
    return (
      <div className={cn(cardClass, "p-8 text-center")}>
        <h2 className="text-lg font-semibold text-foreground">Sign in to post a request</h2>
        <p className="mt-1 text-sm text-muted-foreground">So hosts can message you about your stay.</p>
        <Button asChild className="press mt-5 h-11 gap-2">
          <Link href="/sign-in?redirect_url=/housing-request">
            <LogIn className="h-4 w-4" aria-hidden /> Sign in
          </Link>
        </Button>
      </div>
    );
  }
  if (done) return <HousingRequestSuccess />;
  return (
    <HousingRequestFormView
      onSubmit={async (p) => {
        try {
          await create(p);
          setDone(true);
          window.scrollTo({ top: 0, behavior: "smooth" });
        } catch (err) {
          toast.error(errorMessage(err));
          throw err;
        }
      }}
    />
  );
}
