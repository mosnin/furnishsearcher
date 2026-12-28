import type { Metadata } from "next";
import Link from "next/link";
import { ContentCard, ContentGrid, PublicFrame, PublicHeader } from "@/components/public-page";

export const metadata: Metadata = {
  title: "Press",
  description: "Product information and media inquiries for Getaway.",
};

export default function PressPage() {
  return (
    <PublicFrame>
      <main className="public-content-width">
        <PublicHeader title="Press resources" description="Product information and media inquiries." />
        <ContentGrid>
          <ContentCard title="Published coverage">
            <p>No press coverage has been published here yet.</p>
          </ContentCard>
          <ContentCard
            title="About the product"
            action={
              <Link className="w-outline-button" href="/search">
                Explore current listings
              </Link>
            }
          >
            <p>
              Getaway supports monthly furnished-rental search, direct owner conversations, saved searches and stay
              requests. Owners manage listing details, availability and inquiries in their dashboard.
            </p>
          </ContentCard>
          <ContentCard
            title="Media and brand inquiries"
            action={
              <Link className="w-outline-button" href="/contact">
                Contact us
              </Link>
            }
          >
            <p>Use the contact form for product information or permission to use brand materials.</p>
          </ContentCard>
        </ContentGrid>
      </main>
    </PublicFrame>
  );
}
