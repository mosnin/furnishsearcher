import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DashboardsGallery } from "./gallery";
import { SECTIONS, type GallerySection } from "./sections";
import { ALL_STEPS, type StepId } from "@/components/listing-form/schema";

export const metadata: Metadata = { title: "Gallery: dashboards", robots: { index: false, follow: false } };

/** /dev/gallery/dashboards renders every section; ?only=<section> renders one; &step=<id> opens the listing form at a step. */
export default async function DashboardsGalleryPage({ searchParams }: { searchParams: Promise<{ only?: string; step?: string }> }) {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_GALLERY !== "1") notFound();
  const { only, step } = await searchParams;
  const section = SECTIONS.find((s) => s === only) as GallerySection | undefined;
  const stepId = ALL_STEPS.find((s) => s.id === step)?.id as StepId | undefined;
  return <DashboardsGallery only={section} step={stepId} />;
}
