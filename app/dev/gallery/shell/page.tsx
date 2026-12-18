import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShellGallery, type ShellSection } from "./gallery";

const SHELL_SECTIONS: ShellSection[] = ["navbar", "home", "footer", "host", "cities", "badges", "errors", "auth"];

export const metadata: Metadata = { title: "Gallery: shell, homepage, host profile", robots: { index: false, follow: false } };

/** /dev/gallery/shell renders everything; ?only=<section> renders one section for focused screenshots. */
export default async function ShellGalleryPage({ searchParams }: { searchParams: Promise<{ only?: string }> }) {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_GALLERY !== "1") notFound();
  const { only } = await searchParams;
  const section = SHELL_SECTIONS.find((s) => s === only);
  return <ShellGallery only={section} />;
}
