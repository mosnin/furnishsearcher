import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MessagingGallery } from "./gallery";

export const metadata: Metadata = { title: "Gallery: messaging & bookings", robots: { index: false, follow: false } };

export default function MessagingGalleryPage() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_GALLERY !== "1") notFound();
  return <MessagingGallery />;
}
