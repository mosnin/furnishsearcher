import Link from "next/link";
import { ArrowRight, BarChart3, Building2, FileText, HelpCircle, Scale, ShieldCheck } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { GuideCards } from "@/components/marketing/guide-cards";
import { Faq, FaqJsonLd } from "@/components/marketing/faq";
import { NewsletterForm } from "@/components/marketing/newsletter-form";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/resources",
  title: "Resources",
  description: `Guides, policies and answers for guests and hosts of furnished monthly rentals on ${SITE.name}.`,
});

const LINKS = [
  { href: "/how-it-works", title: "How it works", body: "Search, request, message and book, step by step.", icon: HelpCircle },
  { href: "/list-your-property", title: "Hosting on " + SITE.name, body: "What hosts control, and how listings are reviewed.", icon: Building2 },
  { href: "/market-insights", title: "Market insights", body: "Average monthly prices from active listings on the platform.", icon: BarChart3 },
  { href: "/cancellation-policy", title: "Cancellation policies", body: "How Flexible, Moderate and Strict work for monthly stays.", icon: FileText },
  { href: "/nondiscrimination", title: "Fair housing", body: "Our nondiscrimination policy, accommodations and assistance animals.", icon: Scale },
  { href: "/community-guidelines", title: "Safety and scams", body: "Standards of conduct and how to spot payment scams.", icon: ShieldCheck },
];

const FAQ = [
  {
    q: "How long are stays?",
    a: "Listings are for furnished stays of 30 days or more. Each host sets a minimum and, optionally, a maximum stay in months.",
  },
  {
    q: "How does booking work?",
    a: "You send a booking request for your dates. The host can accept, decline or send you a special offer. Once both sides confirm, the booking is confirmed and the host's check-in instructions become visible to you.",
  },
  {
    q: "Who do I pay, and when?",
    a: "Rent and deposits are set by the host and shown on the listing before you request. Unless a listing says payment is handled on the platform, you pay the host under your rental agreement. Never wire money or pay with gift cards to hold a place you have not verified.",
  },
  {
    q: "What if I need to cancel?",
    a: "Each listing shows its cancellation policy. Our cancellation policies page explains refunds before check-in and the notice needed to end a stay early.",
  },
  {
    q: "How do I report a problem?",
    a: `Use the report option on the listing, profile or message, or email ${SITE.emails.trust}. In an emergency, contact local authorities first.`,
  },
];

export default function ResourcesPage() {
  return (
    <SiteShell>
      <FaqJsonLd items={FAQ} />
      <PageHero
        eyebrow="Resources"
        title="Guides and answers for monthly stays"
        description="Practical guides for guests and hosts, the policies that apply to every stay, and answers to common questions."
      />

      <Section labelledBy="guides-title">
        <Reveal>
          <h2 id="guides-title" className="text-2xl font-semibold tracking-tight text-foreground">
            Guides
          </h2>
        </Reveal>
        <GuideCards className="mt-6" />
      </Section>

      <Section muted labelledBy="more-title">
        <Reveal>
          <h2 id="more-title" className="text-2xl font-semibold tracking-tight text-foreground">
            Policies and tools
          </h2>
        </Reveal>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LINKS.map((l, i) => (
            <Reveal as="li" key={l.href} index={i}>
              <Link
                href={l.href}
                className="lift press group flex h-full items-start gap-4 rounded-xl border border-border bg-card p-5 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                  <l.icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 font-semibold text-foreground">
                    {l.title}
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-fast ease-standard group-hover:translate-x-0.5" aria-hidden />
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{l.body}</span>
                </span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </Section>

      <Section width="narrow" id="faq" labelledBy="faq-title">
        <Reveal>
          <h2 id="faq-title" className="text-2xl font-semibold tracking-tight text-foreground">
            Frequently asked questions
          </h2>
        </Reveal>
        <Faq items={FAQ} className="mt-6" />
      </Section>

      <Section width="narrow" labelledBy="newsletter-title" className="pb-6">
        <Reveal>
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <h2 id="newsletter-title" className="text-xl font-semibold text-foreground">
              Get new guides by email
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">We send an email when we publish something new. No more than that.</p>
            <NewsletterForm source="resources" className="mt-5" />
          </div>
        </Reveal>
      </Section>
    </SiteShell>
  );
}
