import type { Metadata } from "next";
import Link from "next/link";
import {
  ContentActions,
  ContentCard,
  ContentGrid,
  ContentSection,
  PublicFrame,
  PublicHeader,
} from "@/components/public-page";

export const metadata: Metadata = {
  title: "About",
  description: "Getaway connects people looking for furnished monthly housing with owners offering rental spaces.",
};

const FEATURES = [
  {
    title: "Search monthly stays",
    description: "Use location, dates, budget and amenities to narrow your search.",
    href: "/search",
    label: "Browse rentals",
  },
  {
    title: "Speak with the owner",
    description: "Discuss the property, availability and stay arrangements in your conversations.",
    href: "/dashboard/messages",
    label: "Open messages",
  },
  {
    title: "Manage rental spaces",
    description:
      "Keep property details, calendars, inquiries and shared stay documents in your dashboard. Publication requirements apply.",
    href: "/list-your-property",
    label: "Explore owner tools",
  },
];

export default function AboutPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader
          title="A place to search for your monthly stay"
          description="Getaway connects people looking for furnished monthly housing with owners offering rental spaces."
        />
        <ContentGrid>
          {FEATURES.map((item) => (
            <ContentCard
              key={item.title}
              title={item.title}
              action={
                <Link className="w-outline-button" href={item.href}>
                  {item.label}
                </Link>
              }
            >
              <p>{item.description}</p>
            </ContentCard>
          ))}
        </ContentGrid>
        <ContentSection
          title="Review the details"
          description="Amenities, rates and availability come from listing information. Confirm that a property meets your needs and review any agreement before committing."
        >
          <ContentActions
            primary={{ href: "/pricing", label: "Plans and publication requirements" }}
            secondary={{ href: "/contact", label: "Contact us" }}
          />
        </ContentSection>
      </main>
    </PublicFrame>
  );
}
