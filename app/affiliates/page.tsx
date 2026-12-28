import type { Metadata } from "next";
import { ContentSection, PublicFrame, PublicHeader } from "@/components/public-page";
import AffiliateForm from "./affiliate-form";

export const metadata: Metadata = {
  title: "Partnership inquiries",
  description: "Contact Getaway about a potential partnership.",
};

export default function AffiliatesPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="Partnership inquiries"
          description="Tell us about your audience, service or collaboration idea."
        />
        <ContentSection
          className="public-content-section--first"
          title="Get in touch"
          description="Submitting an inquiry does not enroll you in an affiliate program or establish a commission or payout agreement. No commission schedule or affiliate dashboard is currently offered on this page."
        >
          <AffiliateForm />
        </ContentSection>
      </main>
    </PublicFrame>
  );
}
