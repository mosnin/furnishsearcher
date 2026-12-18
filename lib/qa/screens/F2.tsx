import ListingLayout from "@/app/listings/layout";
import ListingDetailPage from "@/app/listings/[id]/page";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import detail from "@/tests/fixtures/qa/F2/listing-detail.json";
import type { QaScreen } from "./types";

const id = detail.listingId;
// One promise for the screen's lifetime: React's `use()` needs a stable thenable.
const params = Promise.resolve({ id });

/** Area F2 - listing detail, public profiles and SEO. */
export const screens: QaScreen[] = [
  {
    id: "f2-listing-detail",
    title: "Listing detail, signed-in traveler",
    path: `/listings/${id}`,
    params: { id },
    fixtures: [tenant, detail],
    render: () => (
      <ListingLayout>
        <ListingDetailPage params={params} />
      </ListingLayout>
    ),
  },
];
