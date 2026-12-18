import { PublicFrame, PublicHeader } from "@/components/public-page";
import { HousingRequestForm } from "./housing-request-form";

/** The page body, shared by the route and its QA screen (lib/qa/screens/F.tsx). */
export function HousingRequestContent() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="Submit a housing request"
          description="Describe the furnished monthly stay you need. Owners with matching properties can reply to you. Agencies can send one request for several travelers."
        />
        <HousingRequestForm />
      </main>
    </PublicFrame>
  );
}
