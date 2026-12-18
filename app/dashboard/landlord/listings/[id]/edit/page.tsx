import type { Metadata } from "next";
import { EditListingPage } from "@/components/listing-form/edit-listing-page";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditListingPage id={id} />;
}
