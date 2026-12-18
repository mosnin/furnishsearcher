import Link from "next/link";
import { Check } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { Faq, FaqJsonLd } from "@/components/marketing/faq";
import { CtaBand } from "@/components/marketing/cta-band";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const metadata = pageMetadata({
  path: "/pricing",
  title: "Pricing",
  description: `${SITE.name} is free for guests and hosts during early access. Any future fee will be shown before you commit.`,
});

const PLANS = [
  {
    name: "Guests",
    price: "Free",
    note: "during early access",
    body: "Find and request furnished homes for stays of a month or more.",
    features: [
      "Plain-language search with filters and a map",
      "Save listings and searches, with email alerts for new matches",
      "Message hosts before you request",
      "Send booking requests and accept special offers",
      "Reviews from guests who completed a stay",
    ],
    cta: { label: "Get early access", href: "/waitlist?role=guest" },
  },
  {
    name: "Hosts",
    price: "Free",
    note: "during early access",
    body: "List a furnished home and choose who stays, on your terms.",
    features: [
      "Listings with photos and video tours",
      "Approve or decline every request; send special offers",
      "Availability calendar with blocked dates",
      "Your own price, deposit, minimum stay, house rules and cancellation policy",
      "Messaging, two-way reviews and listing view analytics",
    ],
    cta: { label: "List your property", href: "/list-your-property" },
    highlight: true,
  },
];

const FAQ = [
  {
    q: "Is it really free?",
    a: "Yes. During early access there is no charge to search, message, request a stay or list a property.",
  },
  {
    q: "Will that change?",
    a: "We may introduce fees or optional paid features in the future. If we do, we will announce them in advance, and any fee will be shown to you before you commit to it. Nothing will be charged retroactively.",
  },
  {
    q: "What do guests pay?",
    a: "Guests pay the rent, deposit and any fees that the host sets and shows on the listing. Those amounts are agreed between guest and host.",
  },
  {
    q: "Do you take a cut of rent?",
    a: "No. We do not take a percentage of rent during early access.",
  },
];

export default function PricingPage() {
  return (
    <SiteShell>
      <FaqJsonLd items={FAQ} />
      <PageHero
        eyebrow="Pricing"
        title="Free while we're in early access"
        description="No fees for guests or hosts while we open city by city. If that changes, you will see any fee before you commit to anything."
        align="center"
      />
      <Section>
        <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
          {PLANS.map((plan, i) => (
            <Reveal key={plan.name} index={i}>
              <div
                className={cn(
                  "flex h-full flex-col rounded-xl border bg-card p-6 shadow-sm sm:p-8",
                  plan.highlight ? "border-primary/40 ring-1 ring-primary/10" : "border-border"
                )}
              >
                <h2 className="text-lg font-semibold text-foreground">{plan.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{plan.body}</p>
                <p className="mt-6 flex items-baseline gap-2">
                  <span className="text-4xl font-semibold tracking-tight text-foreground">{plan.price}</span>
                  <span className="text-sm text-muted-foreground">{plan.note}</span>
                </p>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-3 text-sm text-foreground/90">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.cta.href}
                  className={cn(
                    "press mt-8 inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    plan.highlight
                      ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90"
                      : "border border-input bg-background text-foreground hover:bg-accent"
                  )}
                >
                  {plan.cta.label}
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>
      <Section muted width="narrow" labelledBy="pricing-faq">
        <Reveal>
          <h2 id="pricing-faq" className="text-2xl font-semibold tracking-tight text-foreground">
            Pricing questions
          </h2>
        </Reveal>
        <Faq items={FAQ} className="mt-6" />
      </Section>
      <CtaBand
        title="Get early access"
        body="Join the waitlist and we'll let you know when we open in your city."
        primary={{ label: "Join the waitlist", href: "/waitlist" }}
        secondary={{ label: "How it works", href: "/how-it-works" }}
      />
    </SiteShell>
  );
}
