import type { Metadata } from "next";
import { Suspense } from "react";
import { listingMetadata, loadPublicListing } from "@/lib/seo/listing";
import ListingClient from "./listing-client";
import { ListingJsonLd } from "./listing-json-ld";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return listingMetadata(await loadPublicListing(id), id);
}

/**
 * Server entry for `/listings/[id]`. The visible page is the client component,
 * which loads live data (and owner-only drafts) itself. The structured data
 * streams in its own boundary, so a slow backend never holds back the page.
 */
export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  return (
    <>
      <Suspense fallback={null}>
        <ListingJsonLd id={id} />
      </Suspense>
      <ListingClient id={id} />
    </>
  );
}
