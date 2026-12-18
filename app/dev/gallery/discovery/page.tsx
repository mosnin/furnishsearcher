import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DiscoveryGallery, type GallerySection } from "./gallery";

export const metadata: Metadata = { title: "Gallery: search & listing detail", robots: { index: false, follow: false } };

const SECTIONS: GallerySection[] = ["search", "cards", "map", "detail", "booking", "parts"];

/** /dev/gallery/discovery renders everything; ?only=<section> renders one section (for focused screenshots). */
export default async function DiscoveryGalleryPage({ searchParams }: { searchParams: Promise<{ only?: string }> }) {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_GALLERY !== "1") notFound();
  const { only } = await searchParams;
  const section = SECTIONS.find((s) => s === only);
  return <DiscoveryGallery only={section} />;
}
