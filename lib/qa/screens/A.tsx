import SearchLayout from "@/app/search/layout";
import SearchPage from "@/app/search/page";
import signedOut from "@/tests/fixtures/qa/QA/signed-out.json";
import search from "@/tests/fixtures/qa/A/search.json";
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
];
