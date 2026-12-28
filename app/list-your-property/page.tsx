import type { Metadata } from "next";
import { Reveal } from "@/components/public-experience/motion";
import {
  ContentActions,
  ContentCard,
  ContentFaq,
  ContentGrid,
  ContentSection,
  PublicFrame,
  PublicHeader,
} from "@/components/public-page";

export const metadata: Metadata = {
  title: "List your property",
  description:
    "Prepare your furnished rental, manage availability and speak directly with prospective travelers on Getaway.",
};

const BENEFITS = [
  {
    title: "Prepare your listing",
    description:
      "Create a draft with property details and photos. Paid access and publication checks are required to appear in search.",
  },
  {
    title: "Direct traveler contact",
    description: "Talk with prospective travelers through built-in messaging, without a middleman.",
  },
  {
    title: "Stay requests",
    description: "Review proposed dates and traveler messages before accepting a stay.",
  },
  {
    title: "Listing management",
    description: "Manage availability, photos, pricing and individual rental spaces from your owner dashboard.",
  },
];

const HOW_IT_WORKS = [
  {
    title: "Create your listing",
    description: "Create an account and prepare property details, photos and availability.",
  },
  {
    title: "Complete publication checks",
    description:
      "Complete identity verification, an active paid owner subscription and staff review before your listing can be published.",
  },
  {
    title: "Choose your traveler",
    description:
      "Review inquiries, discuss terms and accept or decline proposed stays. Arrange screening with your chosen provider.",
  },
];

const FAQS = [
  {
    q: "How much does it cost?",
    a: "You can prepare a draft before purchasing a subscription. Publishing requires active paid owner access and completed verification and review. See Plans and pricing for details, and confirm the amount and billing terms at checkout.",
  },
  {
    q: "How do I get paid?",
    a: "Payment is arranged directly between you and your traveler, by bank transfer, check or another method you both agree on. Confirm rent, deposits and any provider fees with your traveler before signing.",
  },
  {
    q: "Can I choose who stays?",
    a: "Yes. You review each inquiry, ask follow-up questions in messages, and accept or decline every request. Getaway does not assign travelers to you.",
  },
];

export default function ListYourPropertyPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="Make room for a monthly stay"
          description="Prepare your furnished rental, manage availability and speak directly with prospective travelers."
        >
          <ContentActions
            primary={{ href: "/dashboard/landlord/listings/new", label: "Prepare your listing" }}
            secondary={{ href: "/pricing", label: "Review plans" }}
          />
        </PublicHeader>
        <ContentSection title="Your property. One workspace." className="public-content-section--first">
          <ContentGrid columns={2}>
            {BENEFITS.map((item) => (
              <ContentCard key={item.title} title={item.title}>
                <p>{item.description}</p>
              </ContentCard>
            ))}
          </ContentGrid>
        </ContentSection>
        <ContentSection title="From draft to your next traveler">
          <ol className="public-workflow">
            {HOW_IT_WORKS.map((item, index) => (
              <Reveal as="li" index={index} key={item.title}>
                <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </Reveal>
            ))}
          </ol>
        </ContentSection>
        <ContentSection
          title="Before you publish"
          description="Keep photos, pricing and availability current, complete identity verification and submit your listing for staff review. Paid access alone does not approve a property."
        >
          <ContentActions secondary={{ href: "/pricing", label: "Plans and publication requirements" }} />
        </ContentSection>
        <ContentSection title="Owner questions">
          <ContentFaq items={FAQS} />
        </ContentSection>
      </main>
    </PublicFrame>
  );
}
