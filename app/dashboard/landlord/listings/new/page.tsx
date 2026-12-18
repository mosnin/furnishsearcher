import type { Metadata } from "next";
import { CreateListingPage } from "@/components/listing-form/create-listing-page";

export const metadata: Metadata = { title: "New listing" };

export default function NewListingPage() {
  return <CreateListingPage />;
}
