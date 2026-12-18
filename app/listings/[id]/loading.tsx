import { ListingDetailSkeleton } from "@/components/listing/listing-sections";
import { SiteShell } from "@/components/site-shell";

export default function ListingLoading() {
  return (
    <SiteShell>
      <ListingDetailSkeleton />
    </SiteShell>
  );
}
