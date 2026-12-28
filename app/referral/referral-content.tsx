import { ContentSection, PublicFrame, PublicHeader } from "@/components/public-page";
import { ReferralPanel } from "./referral-panel";

const STEPS = [
  { title: "Get your link", body: "Create your personal invitation link on this page." },
  { title: "Share it", body: "Send it to friends and colleagues, or post it where you like." },
  { title: "See who joined", body: "When someone creates an account from your link, it shows here." },
];

/** The page body, shared by the route and its QA screen (lib/qa/screens/F.tsx). */
export function ReferralContent() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="Invite friends to Getaway"
          description="Share Getaway with property owners and travelers, and see who joined from your link."
        />
        <ol className="public-workflow">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          ))}
        </ol>
        <ContentSection title="Your invitation link">
          <ReferralPanel />
        </ContentSection>
        <ContentSection title="Program terms">
          <ul className="public-terms-list">
            <li>A referral counts when someone creates a new account from your link. Referrals do not come with rewards or credits.</li>
            <li>You cannot refer yourself or use your own code.</li>
            <li>Getaway may change or end this program at any time.</li>
          </ul>
        </ContentSection>
      </main>
    </PublicFrame>
  );
}
