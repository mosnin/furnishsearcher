import type { Metadata } from "next";
import TopCities from "@/components/top-cities";
import { ContentActions, ContentSection, PublicFrame, PublicHeader } from "@/components/public-page";

export const metadata: Metadata = {
  title: "Explore cities",
  description: "Browse city and state searches for monthly furnished rentals.",
};

export default function CitiesPage() {
  return (
    <PublicFrame>
      <main>
        <div className="public-content-width public-content-width--flush">
          <PublicHeader
            title="Where will your next chapter take you?"
            description="Explore city and state searches. Check current listings for availability, pricing and property details."
          />
        </div>
        <TopCities />
        <div className="public-content-width">
          <ContentSection
            title="Have a place in mind?"
            description="Search by city, state or ZIP, or share your housing needs with property owners."
          >
            <ContentActions
              primary={{ href: "/search", label: "Search rentals" }}
              secondary={{ href: "/housing-request", label: "Create a housing request" }}
            />
          </ContentSection>
        </div>
      </main>
    </PublicFrame>
  );
}
