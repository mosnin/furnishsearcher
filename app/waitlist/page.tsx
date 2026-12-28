import type { Metadata } from "next";
import { ContentFaq, ContentSection, PublicFrame, PublicHeader } from "@/components/public-page";
import { WaitlistForm } from "./waitlist-form";

export const metadata: Metadata = {
  title: "Join the waitlist",
  description: "Leave your email to hear from Getaway about furnished monthly stays and listing your home.",
  alternates: { canonical: "/waitlist" },
};

const FAQ = [
  {
    q: "What happens after I join?",
    a: "We keep your email on the list and write to you with Getaway updates. Joining again with the same address does not add a second entry.",
  },
  {
    q: "Does joining cost anything?",
    a: "No. Joining the waitlist is free and does not create an account or a subscription.",
  },
  {
    q: "Can I join as both a traveler and a property owner?",
    a: "Yes. Choose “Both” and we will keep both in mind when we write to you.",
  },
  {
    q: "How do I leave the waitlist?",
    a: "Send a request through the contact form and we will remove your details.",
  },
];

export default function WaitlistPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="Join the Getaway waitlist"
          description="Leave your email and we will let you know about furnished monthly stays and listing your home on Getaway."
        />
        <WaitlistForm />
        <ContentSection title="Questions">
          <ContentFaq items={FAQ} />
        </ContentSection>
      </main>
    </PublicFrame>
  );
}
