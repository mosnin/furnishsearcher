import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Building2, MessageSquare, ShieldCheck } from "lucide-react";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { Faq } from "@/components/marketing/faq";
import { CtaBand } from "@/components/marketing/cta-band";
import { GuideCards } from "@/components/marketing/guide-cards";
import { LegalDocument, P, UL, Notice, LegalTable } from "@/components/legal/legal-document";
import { MarketingClientGallery, type MarketingClientSection } from "./gallery";

export const metadata: Metadata = { title: "Gallery: marketing & legal", robots: { index: false, follow: false } };

const SECTIONS = ["layout", "legal", "waitlist", "forms", "insights", "consent"] as const;
type Only = (typeof SECTIONS)[number];

/** /dev/gallery/marketing renders everything; ?only=<section> renders one section. */
export default async function MarketingGalleryPage({ searchParams }: { searchParams: Promise<{ only?: string }> }) {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_GALLERY !== "1") notFound();
  const { only: raw } = await searchParams;
  const only = SECTIONS.find((s) => s === raw) as Only | undefined;
  const show = (s: Only) => !only || only === s;
  const clientOnly = only && only !== "layout" && only !== "legal" ? (only as MarketingClientSection) : undefined;

  return (
    <main id="main" className="pb-24">
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold text-muted-foreground">Development</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">Marketing &amp; legal gallery</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sections: {SECTIONS.join(", ")}. Use ?only=&lt;section&gt;.</p>
      </div>

      {show("layout") ? (
        <div className="mt-10 border-y border-border">
          <PageHero
            eyebrow="Page hero"
            title="A better home base for the months in between"
            description="Standard marketing header with eyebrow, headline and lead paragraph."
          />
          <Section>
            <FeatureGrid
              features={[
                { icon: ShieldCheck, title: "You approve every guest", body: "Nothing is booked until you accept." },
                { icon: MessageSquare, title: "Messaging with a record", body: "Booking updates posted in the conversation." },
                { icon: Building2, title: "Built for mid-term stays", body: "Monthly pricing and stay lengths in months." },
              ]}
            />
          </Section>
          <Section muted width="narrow">
            <Faq
              items={[
                { q: "What does it cost to list?", a: "Listing is free during early access." },
                { q: "How long are stays?", a: "Stays are 30 days or longer." },
              ]}
            />
          </Section>
          <Section>
            <GuideCards />
          </Section>
          <CtaBand
            title="Get early access"
            body="Join the waitlist and we'll let you know when we open in your city."
            primary={{ label: "Join the waitlist", href: "/waitlist" }}
            secondary={{ label: "How it works", href: "/how-it-works" }}
          />
        </div>
      ) : null}

      {show("legal") ? (
        <div className="mt-10 border-y border-border">
          <LegalDocument
            slug="terms"
            title="Sample legal document"
            sections={[
              { id: "g-one", title: "Paragraphs", content: <P>Legal body text uses a 15px size with a 28px line height for comfortable reading of long documents.</P> },
              { id: "g-two", title: "Lists and notices", content: <><UL items={["First item", "Second item"]} /><Notice>Important notice block.</Notice></> },
              {
                id: "g-three",
                title: "Tables",
                content: <LegalTable head={["Name", "Type", "Purpose", "Duration"]} rows={[["cookie_consent", "Necessary", "Stores your choice", "180 days"]]} />,
              },
            ]}
          />
        </div>
      ) : null}

      {!only || clientOnly ? (
        <div className="mx-auto mt-16 max-w-6xl px-4 sm:px-6 lg:px-8">
          <MarketingClientGallery only={clientOnly} />
        </div>
      ) : null}
    </main>
  );
}
