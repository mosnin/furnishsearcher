import { listingJsonLd, loadPublicListing } from "@/lib/seo/listing";
import { serializeJsonLd } from "@/lib/seo/site";

/** schema.org data for a public listing; nothing for drafts or on a timeout. */
export async function ListingJsonLd({ id }: { id: string }) {
  const load = await loadPublicListing(id);
  if (load.status !== "ok") return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd(listingJsonLd(load.listing)),
      }}
    />
  );
}
