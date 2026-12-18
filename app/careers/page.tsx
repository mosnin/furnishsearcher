import type { Metadata } from "next";
import { ContentActions, ContentSection, PublicFrame, PublicHeader } from "@/components/public-page";

export const metadata: Metadata = {
  title: "Careers",
  description: "Published career opportunities at globe.",
};

export default function CareersPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader title="Careers" description="Published opportunities at globe." />
        <ContentSection
          className="public-content-section--first"
          title="No published openings"
          description="There are no job openings published here at this time."
        >
          <ContentActions
            primary={{ href: "/about", label: "Explore the product" }}
            secondary={{ href: "/contact", label: "General inquiries" }}
          />
        </ContentSection>
      </main>
    </PublicFrame>
  );
}
