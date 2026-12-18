"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Loader2, Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Uploader } from "@/components/photo-upload";
import { cn } from "@/lib/utils";
import { ALL_STEPS, listingSchema, type ListingFormValues, type StepId } from "./schema";
import { StepIndicator } from "./step-indicator";
import { BasicsStep, DetailsStep, LocationStep, PhotosStep, TagsStep, TermsStep, VideoStep } from "./steps";
import { ReviewStep } from "./review";
import { useLeaveGuard } from "./use-leave-guard";

export interface ListingFormProps {
  mode: "create" | "edit";
  initialValues: ListingFormValues;
  /** Resolve on success; throw to keep the form dirty (the caller toasts). */
  onSubmit: (values: ListingFormValues) => Promise<void>;
  uploader: Uploader;
  /** Video manager, only once the listing exists (edit mode). Omit to hide the Video step. */
  videoSlot?: ReactNode;
  initialStep?: StepId;
  /** Earliest selectable availability date (YYYY-MM-DD). */
  minDate?: string;
  /** Rendered above the step card (banners). */
  header?: ReactNode;
}

/**
 * Multi-step listing editor shared by the create and edit pages. Validates each
 * step with zod before moving on; edit mode can jump between steps and save from any step.
 */
export function ListingForm({ mode, initialValues, onSubmit, uploader, videoSlot, initialStep, minDate, header }: ListingFormProps) {
  const isEdit = mode === "edit";
  const steps = useMemo(() => ALL_STEPS.filter((s) => s.id !== "video" || videoSlot), [videoSlot]);
  const form = useForm<ListingFormValues>({
    resolver: zodResolver(listingSchema),
    defaultValues: initialValues,
    mode: "onTouched",
  });
  const [step, setStep] = useState<StepId>(initialStep && steps.some((s) => s.id === initialStep) ? initialStep : "basics");
  const [furthest, setFurthest] = useState(() => (isEdit ? steps.length - 1 : 0));
  const [submitting, setSubmitting] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  const { isDirty, errors } = form.formState;
  useLeaveGuard(isDirty && !submitting);

  const index = steps.findIndex((s) => s.id === step);
  const current = steps[index];

  const erroredSteps = steps.filter((s) => s.fields.some((f) => (errors as FieldErrors<ListingFormValues>)[f])).map((s) => s.id);

  const go = (id: StepId) => {
    setStep(id);
    const i = steps.findIndex((s) => s.id === id);
    setFurthest((f) => Math.max(f, i));
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const next = async () => {
    const ok = await form.trigger(current.fields, { shouldFocus: true });
    if (ok && index < steps.length - 1) go(steps[index + 1].id);
  };

  const submit = form.handleSubmit(
    async (values) => {
      setSubmitting(true);
      try {
        await onSubmit(values);
        form.reset(values);
      } catch {
        // caller reported the error
      } finally {
        setSubmitting(false);
      }
    },
    (errs) => {
      const first = steps.find((s) => s.fields.some((f) => errs[f]));
      if (first && first.id !== step) go(first.id);
    }
  );

  const values = form.watch();

  return (
    <div ref={topRef} className="scroll-mt-6 space-y-5">
      {header}
      <StepIndicator
        steps={steps}
        current={step}
        errored={erroredSteps}
        reachable={(id) => steps.findIndex((s) => s.id === id) <= furthest}
        onSelect={go}
      />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step === "review" || isEdit) void submit();
          else void next();
        }}
        className="rounded-xl border border-border bg-card shadow-sm"
      >
        <div key={step} className="page-in p-4 sm:p-6">
          {step === "basics" && <BasicsStep form={form} />}
          {step === "location" && <LocationStep form={form} />}
          {step === "details" && <DetailsStep form={form} minDate={minDate} />}
          {step === "photos" && <PhotosStep form={form} uploader={uploader} />}
          {step === "video" && <VideoStep slot={videoSlot} />}
          {step === "tags" && <TagsStep form={form} />}
          {step === "terms" && <TermsStep form={form} />}
          {step === "review" && <ReviewStep values={values} onEdit={go} isEdit={isEdit} />}
        </div>

        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-b-xl border-t border-border bg-card/95 px-4 py-3 sm:px-6",
            isEdit && "sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-10 backdrop-blur md:bottom-0"
          )}
        >
          <Button
            type="button"
            variant="ghost"
            className="press h-11 gap-1.5"
            disabled={index === 0 || submitting}
            onClick={() => go(steps[index - 1].id)}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </Button>
          <div className="flex items-center gap-2">
            {isEdit && step !== "review" && (
              <Button type="button" variant="outline" className="press hidden h-11 gap-1.5 sm:inline-flex" onClick={() => void next()} disabled={submitting}>
                Next <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            )}
            {isEdit ? (
              <Button type="submit" className="press h-11 gap-1.5" disabled={submitting || !isDirty}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />}
                {isDirty ? "Save changes" : "Saved"}
              </Button>
            ) : step === "review" ? (
              <Button type="submit" className="press h-11 gap-1.5" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
                Submit for review
              </Button>
            ) : (
              <Button type="submit" className="press h-11 gap-1.5">
                Next <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
