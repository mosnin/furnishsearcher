import ListingLayout from "@/app/listings/layout";
import ListingClient from "@/app/listings/[id]/listing-client";
import ListingDetailLoading from "@/app/listings/[id]/loading";
import ListingError from "@/app/listings/[id]/error";
import LandlordLayout from "@/app/landlords/layout";
import LandlordProfilePage from "@/app/landlords/[id]/page";
import TravelerLayout from "@/app/travelers/layout";
import TravelerProfile from "@/app/travelers/[id]/page";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import signedOut from "@/tests/fixtures/qa/QA/signed-out.json";
import detail from "@/tests/fixtures/qa/F2/listing-detail.json";
import owner from "@/tests/fixtures/qa/F2/landlord-profile.json";
import traveler from "@/tests/fixtures/qa/F2/traveler-profile.json";
import type { QaScreen } from "./types";

const id = detail.listingId;
const ownerId = owner.landlordId;
const travelerId = traveler.travelerId;
// One promise per id for the screen's lifetime: React's `use()` needs a stable thenable.
const ownerParams = Promise.resolve({ id: ownerId });
const travelerParams = Promise.resolve({ id: travelerId });

const listing = (render = () => <ListingClient id={id} />) => () => (
  <ListingLayout>{render()}</ListingLayout>
);

/** Area F2 - listing detail, public profiles and SEO. */
export const screens: QaScreen[] = [
  {
    id: "f2-listing-detail",
    title: "Listing detail, signed-in traveler",
    path: `/listings/${id}`,
    params: { id },
    fixtures: [tenant, detail],
    render: listing(),
  },
  {
    id: "f2-listing-signed-out",
    title: "Listing detail, signed-out visitor",
    path: `/listings/${id}`,
    params: { id },
    fixtures: [detail, signedOut],
    render: listing(),
  },
  {
    id: "f2-listing-not-found",
    title: "Listing that is not public",
    path: `/listings/${id}`,
    params: { id },
    fixtures: [signedOut, { results: { "listings:getById": null } }],
    render: listing(),
  },
  {
    id: "f2-listing-loading",
    title: "Listing loading skeleton",
    path: `/listings/${id}`,
    params: { id },
    fixtures: [signedOut],
    render: listing(() => <ListingDetailLoading />),
  },
  {
    id: "f2-listing-error",
    title: "Listing error page",
    path: `/listings/${id}`,
    params: { id },
    fixtures: [signedOut],
    render: listing(() => (
      <ListingError error={new Error("qa")} reset={() => undefined} />
    )),
  },
  {
    id: "f2-landlord-profile",
    title: "Public owner profile",
    path: `/landlords/${ownerId}`,
    params: { id: ownerId },
    fixtures: [signedOut, owner],
    render: () => (
      <LandlordLayout>
        <LandlordProfilePage params={ownerParams} />
      </LandlordLayout>
    ),
  },
  {
    id: "f2-landlord-loading",
    title: "Public owner profile loading",
    path: `/landlords/${ownerId}`,
    params: { id: ownerId },
    fixtures: [
      signedOut,
      { results: { "users:getPublicProfile": { $loading: true } } },
    ],
    render: () => (
      <LandlordLayout>
        <LandlordProfilePage params={ownerParams} />
      </LandlordLayout>
    ),
  },
  {
    id: "f2-landlord-not-found",
    title: "Owner profile that is not available",
    path: `/landlords/${ownerId}`,
    params: { id: ownerId },
    fixtures: [signedOut, { results: { "users:getPublicProfile": null } }],
    render: () => (
      <LandlordLayout>
        <LandlordProfilePage params={ownerParams} />
      </LandlordLayout>
    ),
  },
  {
    id: "f2-traveler-profile",
    title: "Traveler profile seen by their host",
    path: `/travelers/${travelerId}`,
    params: { id: travelerId },
    fixtures: [landlord, traveler],
    render: () => (
      <TravelerLayout>
        <TravelerProfile params={travelerParams} />
      </TravelerLayout>
    ),
  },
  {
    id: "f2-traveler-signed-out",
    title: "Traveler profile, signed out",
    path: `/travelers/${travelerId}`,
    params: { id: travelerId },
    fixtures: [signedOut],
    render: () => (
      <TravelerLayout>
        <TravelerProfile params={travelerParams} />
      </TravelerLayout>
    ),
  },
  {
    id: "f2-traveler-private",
    title: "Traveler profile without a shared stay",
    path: `/travelers/${travelerId}`,
    params: { id: travelerId },
    fixtures: [
      landlord,
      traveler,
      { results: { "reviews:travelerProfile": null } },
    ],
    render: () => (
      <TravelerLayout>
        <TravelerProfile params={travelerParams} />
      </TravelerLayout>
    ),
  },
];
