import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminGallery } from "./gallery";

export const metadata: Metadata = { title: "Gallery: admin", robots: { index: false, follow: false } };

/** Fixture-driven admin components (no Convex calls). */
export default function AdminGalleryPage() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_GALLERY !== "1") notFound();
  return <AdminGallery />;
}
