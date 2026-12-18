import SearchLayout from "@/app/search/layout";
import SearchPage from "@/app/search/page";
import GuidedSearchPage from "@/app/search/guided/page";
import HomePage from "@/app/page";
import signedOut from "@/tests/fixtures/qa/QA/signed-out.json";
import tenant from "@/tests/fixtures/qa/QA/account-tenant.json";
import search from "@/tests/fixtures/qa/A/search.json";
import intent from "@/tests/fixtures/qa/A/intent.json";
import empty from "@/tests/fixtures/qa/A/empty.json";
import guided from "@/tests/fixtures/qa/A/guided.json";
import DashboardLayout from "@/app/dashboard/layout";
import landlord from "@/tests/fixtures/qa/QA/account-landlord.json";
import { ListingTagPicker } from "@/components/listing-tag-picker";
import type { Id } from "@/convex/_generated/dataModel";
import type { QaScreen } from "./types";

/** Area A - discovery and search. */
export const screens: QaScreen[] = [
  {
    id: "a-search-austin",
    title: "Search results for Austin, signed out",
    path: "/search?location=Austin%2C%20TX",
    fixtures: [signedOut, search],
    render: () => (
      <SearchLayout>
        <SearchPage />
      </SearchLayout>
    ),
  },
  {
    id: "a-search-intent",
    title: "Intent search: rustic winter cabin in Arizona",
    path: "/search?state=AZ&propertyType=Cabin&tags=rustic%2Cwinter&text=wood%20stove",
    fixtures: [signedOut, intent],
    render: () => (
      <SearchLayout>
        <SearchPage />
      </SearchLayout>
    ),
  },
  {
    id: "a-search-empty",
    title: "Search with no matches",
    path: "/search?location=Bend%2C%20OR&maxPrice=900",
    fixtures: [signedOut, empty],
    render: () => (
      <SearchLayout>
        <SearchPage />
      </SearchLayout>
    ),
  },
  {
    id: "a-guided-signed-in",
    title: "Guided search, signed in with AI available",
    path: "/search/guided",
    fixtures: [tenant, guided],
    render: () => (
      <SearchLayout>
        <GuidedSearchPage />
      </SearchLayout>
    ),
  },
  {
    id: "a-home",
    title: "Home with the property showcase",
    path: "/",
    fixtures: [signedOut, search],
    render: () => <HomePage />,
  },
  {
    // The picker G mounts in the landlord listing editor (dashboard surface).
    id: "a-tag-picker",
    title: "Owner search tag picker in the landlord dashboard",
    path: "/dashboard/landlord/listings",
    fixtures: [landlord],
    render: () => (
      <DashboardLayout>
        <ListingTagPicker
          listingId={"qa_listing" as Id<"listings">}
          initialTags={["rustic", "winter", "mountain"]}
        />
      </DashboardLayout>
    ),
  },
];
