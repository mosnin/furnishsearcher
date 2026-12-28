import type { Metadata } from "next";
import { ContentActions, ContentSection, PublicFrame, PublicHeader } from "@/components/public-page";

export const metadata: Metadata = {
  title: "Customer stories",
  description: "Customer stories and property reviews on Getaway.",
};

export default function SuccessStoriesPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader title="Customer stories" description="Experiences with monthly furnished rentals." />
        <ContentSection
          className="public-content-section--first"
          title="No published stories yet"
          description="There are no published customer stories here yet. You can find available property reviews on individual listing pages."
        >
          <ContentActions primary={{ href: "/search", label: "Browse listings and reviews" }} />
        </ContentSection>
        <ContentSection
          title="Planning your next stay?"
          description="Compare availability and amenities, ask the owner questions, and review the terms before agreeing to a stay."
        >
          <ContentActions
            primary={{ href: "/search", label: "Search rentals" }}
            secondary={{ href: "/list-your-property", label: "Explore owner tools" }}
          />
        </ContentSection>
      </main>
    </PublicFrame>
  );
}
