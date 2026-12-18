"use client";

import Link from "next/link";
import { Controller, type UseFormReturn } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PhotoUpload, type Uploader } from "@/components/photo-upload";
import { TagPicker } from "@/components/tag-picker";
import { PROPERTY_TYPES } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { Field, controlClass } from "./field";
import { AMENITY_OPTIONS, CANCELLATION_POLICIES, STATE_OPTIONS, type ListingFormValues } from "./schema";

type Form = UseFormReturn<ListingFormValues>;

function StepHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function SelectField({
  form,
  name,
  label,
  options,
  placeholder,
  hint,
  optional,
}: {
  form: Form;
  name: "propertyType" | "state" | "bedrooms" | "bathrooms" | "minStay" | "maxStay";
  label: string;
  options: { value: string; label: string }[];
  placeholder: string;
  hint?: string;
  optional?: boolean;
}) {
  const error = form.formState.errors[name]?.message;
  return (
    <Field id={`lf-${name}`} label={label} error={error} hint={hint} optional={optional}>
      {(aria) => (
        <Controller
          control={form.control}
          name={name}
          render={({ field }) => (
            <Select value={field.value ? String(field.value) : optional ? "none" : undefined} onValueChange={(v) => field.onChange(v === "none" ? "" : v)}>
              <SelectTrigger {...aria} className={controlClass} onBlur={field.onBlur}>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
              <SelectContent>
                {optional && <SelectItem value="none">No maximum</SelectItem>}
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      )}
    </Field>
  );
}

function MoneyField({ form, name, label, hint, optional }: { form: Form; name: "price" | "securityDeposit" | "cleaningFee"; label: string; hint?: string; optional?: boolean }) {
  return (
    <Field id={`lf-${name}`} label={label} hint={hint} optional={optional} error={form.formState.errors[name]?.message}>
      {(aria) => (
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
          <Input {...aria} {...form.register(name)} inputMode="decimal" autoComplete="off" className={cn(controlClass, "pl-7")} />
        </div>
      )}
    </Field>
  );
}

const months = (n: number) => `${n} month${n === 1 ? "" : "s"}`;

export function BasicsStep({ form }: { form: Form }) {
  const { register, formState, watch } = form;
  const description = watch("description") ?? "";
  return (
    <div>
      <StepHeading title="The basics" description="A clear title and an honest description get more qualified inquiries." />
      <div className="grid gap-5">
        <Field id="lf-title" label="Title" hint="Example: Sunny 1BR near Rose Medical Center with parking" error={formState.errors.title?.message}>
          {(aria) => <Input {...aria} {...register("title")} maxLength={120} className={controlClass} />}
        </Field>
        <SelectField
          form={form}
          name="propertyType"
          label="Property type"
          placeholder="Choose a type"
          options={PROPERTY_TYPES.map((t) => ({ value: t, label: t }))}
        />
        <Field
          id="lf-description"
          label="Description"
          hint={`${description.trim().length} / 5,000 characters. Mention the neighborhood, commute, workspace and what's included.`}
          error={formState.errors.description?.message}
        >
          {(aria) => <Textarea {...aria} {...register("description")} rows={8} maxLength={5000} className="aria-[invalid=true]:border-destructive" />}
        </Field>
      </div>
    </div>
  );
}

export function LocationStep({ form }: { form: Form }) {
  const { register, formState } = form;
  return (
    <div>
      <StepHeading
        title="Location"
        description="Guests see the city and an approximate area. The street address is shared only after a booking is confirmed."
      />
      <div className="grid gap-5 sm:grid-cols-6">
        <Field id="lf-address" label="Street address" className="sm:col-span-6" error={formState.errors.address?.message}>
          {(aria) => <Input {...aria} {...register("address")} autoComplete="street-address" className={controlClass} />}
        </Field>
        <Field id="lf-city" label="City" className="sm:col-span-3" error={formState.errors.city?.message}>
          {(aria) => <Input {...aria} {...register("city")} autoComplete="address-level2" className={controlClass} />}
        </Field>
        <div className="sm:col-span-2">
          <SelectField form={form} name="state" label="State" placeholder="State" options={STATE_OPTIONS.map((s) => ({ value: s.code, label: s.name }))} />
        </div>
        <Field id="lf-zip" label="ZIP" className="sm:col-span-1" error={formState.errors.zip?.message}>
          {(aria) => <Input {...aria} {...register("zip")} inputMode="numeric" autoComplete="postal-code" maxLength={10} className={controlClass} />}
        </Field>
      </div>
    </div>
  );
}

export function DetailsStep({ form, minDate }: { form: Form; minDate?: string }) {
  const { register, formState, control } = form;
  const toggles = [
    { name: "petFriendly", label: "Pets allowed", hint: "Guests can request to bring pets." },
    { name: "utilitiesIncluded", label: "Utilities included", hint: "Electricity, water, gas and internet are in the rent." },
    { name: "parkingIncluded", label: "Parking included", hint: "A dedicated spot or garage comes with the home." },
  ] as const;
  return (
    <div>
      <StepHeading title="Details and pricing" description="Monthly rent, space and what's included." />
      <div className="grid gap-5 sm:grid-cols-2">
        <MoneyField form={form} name="price" label="Monthly rent" hint="Before cleaning fee and deposit." />
        <Field id="lf-availableFrom" label="Available from" error={formState.errors.availableFrom?.message} hint="The first date a guest can move in.">
          {(aria) => <Input {...aria} type="date" min={minDate} {...register("availableFrom")} className={controlClass} />}
        </Field>
        <SelectField
          form={form}
          name="bedrooms"
          label="Bedrooms"
          placeholder="Bedrooms"
          options={Array.from({ length: 11 }, (_, i) => ({ value: String(i), label: i === 0 ? "Studio" : String(i) }))}
        />
        <SelectField
          form={form}
          name="bathrooms"
          label="Bathrooms"
          placeholder="Bathrooms"
          options={Array.from({ length: 16 }, (_, i) => (i + 1) / 2).map((n) => ({ value: String(n), label: String(n) }))}
        />
        <Field id="lf-maxGuests" label="Maximum guests" error={formState.errors.maxGuests?.message}>
          {(aria) => <Input {...aria} {...register("maxGuests")} inputMode="numeric" className={controlClass} />}
        </Field>
      </div>

      <fieldset className="mt-8">
        <legend className="text-sm font-semibold text-foreground">Included</legend>
        <div className="mt-3 divide-y divide-border rounded-xl border border-border">
          {toggles.map((t) => (
            <Controller
              key={t.name}
              control={control}
              name={t.name}
              render={({ field }) => (
                <label htmlFor={`lf-${t.name}`} className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 px-4 py-3">
                  <span>
                    <span className="block text-sm font-medium text-foreground">{t.label}</span>
                    <span className="block text-xs text-muted-foreground">{t.hint}</span>
                  </span>
                  <Switch id={`lf-${t.name}`} checked={field.value} onCheckedChange={field.onChange} className="pop" data-active={field.value} />
                </label>
              )}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-8">
        <legend className="text-sm font-semibold text-foreground">Amenities</legend>
        <Controller
          control={control}
          name="amenities"
          render={({ field }) => (
            <div className="mt-3 grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {AMENITY_OPTIONS.map((a) => {
                const id = `lf-amenity-${a.replace(/\W+/g, "-").toLowerCase()}`;
                const checked = field.value.includes(a);
                return (
                  <label key={a} htmlFor={id} className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-accent">
                    <Checkbox
                      id={id}
                      checked={checked}
                      onCheckedChange={(c) => field.onChange(c ? [...field.value, a] : field.value.filter((x) => x !== a))}
                    />
                    <span className="text-sm text-foreground">{a}</span>
                  </label>
                );
              })}
            </div>
          )}
        />
      </fieldset>
    </div>
  );
}

export function PhotosStep({ form, uploader }: { form: Form; uploader: Uploader }) {
  const error = form.formState.errors.photos?.message ?? form.formState.errors.photos?.root?.message;
  return (
    <div>
      <StepHeading
        title="Photos"
        description="Add up to 30. The first photo is the cover in search. Bright, wide shots of every room work best."
      />
      <Controller
        control={form.control}
        name="photos"
        render={({ field }) => (
          <PhotoUpload value={field.value} onChange={field.onChange} uploader={uploader} invalid={Boolean(error)} describedBy={error ? "lf-photos-error" : undefined} />
        )}
      />
      {error && (
        <p id="lf-photos-error" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function VideoStep({ slot }: { slot: React.ReactNode }) {
  return (
    <div id="video">
      <StepHeading title="Video tour" description="Optional. Videos are reviewed and processed before they show on your listing." />
      {slot}
    </div>
  );
}

export function TagsStep({ form }: { form: Form }) {
  return (
    <div>
      <StepHeading
        title="Tags"
        description="Tags are how guests find you when they search the way they think, like “cozy cabin for winter near skiing”. Pick what's genuinely true."
      />
      <Controller control={form.control} name="tags" render={({ field }) => <TagPicker value={field.value} onChange={field.onChange} max={16} />} />
      {form.formState.errors.tags?.message && <p className="mt-2 text-sm text-destructive">{form.formState.errors.tags.message}</p>}
      <p className="mt-6 text-xs text-muted-foreground">
        Some tags are added automatically from your amenities (for example Pool, Gym and In-unit laundry).
      </p>
    </div>
  );
}

export function TermsStep({ form }: { form: Form }) {
  const { register, formState, control } = form;
  const stayOptions = (max: number) => Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: months(i + 1) }));
  return (
    <div>
      <StepHeading title="Stay terms" description="Set expectations up front so requests match what you offer." />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField form={form} name="minStay" label="Minimum stay" placeholder="Minimum" options={stayOptions(24)} />
        <SelectField form={form} name="maxStay" label="Maximum stay" placeholder="No maximum" options={stayOptions(36)} optional />
        <MoneyField form={form} name="securityDeposit" label="Security deposit" optional hint="Refundable, collected before move-in." />
        <MoneyField form={form} name="cleaningFee" label="Cleaning fee" optional hint="One-time, added to the stay total." />
      </div>

      <fieldset className="mt-8">
        <legend className="text-sm font-semibold text-foreground">Cancellation policy</legend>
        <p className="text-xs text-muted-foreground">
          See{" "}
          <Link href="/cancellation-policy" className="font-medium text-primary underline-offset-4 hover:underline" target="_blank">
            how cancellation policies work
          </Link>{" "}
          for the exact terms.
        </p>
        <Controller
          control={control}
          name="cancellationPolicy"
          render={({ field }) => (
            <div role="radiogroup" aria-label="Cancellation policy" className="mt-3 grid gap-3 sm:grid-cols-3">
              {CANCELLATION_POLICIES.map((p) => {
                const on = field.value === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => field.onChange(p.id)}
                    className={cn(
                      "press rounded-xl border p-4 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      on ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:border-primary/40 hover:bg-accent"
                    )}
                  >
                    <span className="block text-sm font-semibold text-foreground">{p.label}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{p.description}</span>
                  </button>
                );
              })}
            </div>
          )}
        />
      </fieldset>

      <div className="mt-8 grid gap-5">
        <Field id="lf-houseRules" label="House rules" optional hint="Quiet hours, smoking, guests, pets. Shown on your listing." error={formState.errors.houseRules?.message}>
          {(aria) => <Textarea {...aria} {...register("houseRules")} rows={4} maxLength={2000} />}
        </Field>
        <Field
          id="lf-checkInInstructions"
          label="Check-in instructions"
          optional
          hint="Private: only shared with guests after their booking is confirmed. Lockbox codes, parking, Wi-Fi."
          error={formState.errors.checkInInstructions?.message}
        >
          {(aria) => <Textarea {...aria} {...register("checkInInstructions")} rows={4} maxLength={2000} />}
        </Field>
      </div>
    </div>
  );
}
