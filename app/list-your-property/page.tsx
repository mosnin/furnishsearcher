import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardCheck, MessageSquare, ShieldCheck, SlidersHorizontal, Star, Tags, Video } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Magnetic, Reveal, WordReveal } from "@/components/motion";
import { Section } from "@/components/marketing/page-hero";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { Faq, FaqJsonLd } from "@/components/marketing/faq";
import { CtaBand } from "@/components/marketing/cta-band";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/list-your-property",
  title: "List your property",
  description: `Host furnished stays of 30 days or more on ${SITE.name}. Approve every guest, set your own terms, and message guests before you accept. Free during early access.`,
});

const FEATURES = [
  { icon: ShieldCheck, title: "You approve every guest", body: "Guests send a request with their dates and details. Nothing is booked until you accept, and you can message them first." },
  { icon: CalendarDays, title: "Built for mid-term stays", body: "Set a minimum and maximum stay in months, monthly pricing, and block dates on your availability calendar." },
  { icon: SlidersHorizontal, title: "Your terms, up front", body: "Deposit, cleaning fee, house rules and a Flexible, Moderate or Strict cancellation policy, shown to guests before they request." },
  { icon: MessageSquare, title: "Messaging that keeps a record", body: "Talk to guests in one place, with booking updates posted in the conversation." },
  { icon: Video, title: "Photos and video tours", body: "Upload a video walkthrough so guests can see the space before committing to a month or more." },
  { icon: Star, title: "Reviews from real stays", body: "Two-way reviews, only after a completed stay, revealed when both sides have written theirs or the review window closes." },
];

const STEPS = [
  { icon: ClipboardCheck, title: "Create your listing", body: "Add photos, an optional video, monthly price, stay length, fees and house rules." },
  { icon: Tags, title: "Describe what makes it right", body: "Tag your home's style, setting and who it suits, so the right guests find it in search." },
  { icon: ShieldCheck, title: "We review it", body: "Every new listing is reviewed before it is published, to keep the marketplace accurate and safe." },
  { icon: MessageSquare, title: "Choose your guests", body: "Answer questions, accept or decline requests, or send a special offer with your own dates and price." },
];

const FAQ = [
  { q: "What does it cost to list?", a: "Listing is free during early access. If we introduce fees for hosts, you will see them before you commit to anything." },
  { q: "How long are stays?", a: "Stays are 30 days or longer. You choose your minimum stay, and optionally a maximum, in months." },
  { q: "Do I have to accept every request?", a: "No. You review each request and decide. Your decisions must comply with fair housing law and our nondiscrimination policy." },
  { q: "How do guests pay?", a: "You set the rent, deposit and fees shown on your listing, and you and your guest agree the payment terms in your rental agreement." },
  { q: "When does the guest see my address?", a: "Your exact address and check-in instructions are shown only after a booking is confirmed. Before that, guests see an approximate location." },
  { q: "What are my responsibilities?", a: "Accurate listings, a safe home, compliance with local rules and taxes, and honoring confirmed bookings. Our Host Terms explain the details." },
];

export default function ListYourPropertyPage() {
  return (
    <SiteShell>
      <FaqJsonLd items={FAQ} />
      <section className="border-b border-border bg-gradient-to-b from-muted/70 to-background">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <p className="text-sm font-semibold text-muted-foreground">For hosts</p>
          <WordReveal
            text="Host the guests who stay for months, on your terms"
            className="mt-2 max-w-3xl text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl"
          />
          <p className="mt-5 max-w-2xl text-pretty text-lg text-muted-foreground">
            {SITE.name} connects hosts of furnished homes with travel nurses, people relocating, corporate travelers and remote workers looking
            for 30 days or more. You decide who stays.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Magnetic className="flex sm:inline-flex">
              <Link
                href="/dashboard/landlord/listings/new"
                className="press inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-primary px-6 text-[15px] font-semibold text-primary-foreground shadow-sm transition-colors duration-fast hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                Create a listing
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Magnetic>
            <Link
              href="/waitlist?role=host"
              className="press inline-flex h-12 items-center justify-center rounded-xl border border-input bg-background px-6 text-[15px] font-medium text-foreground transition-colors duration-fast hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Join the host waitlist
            </Link>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">Free during early access.</p>
        </div>
      </section>

      <Section labelledBy="why-host">
        <Reveal>
          <h2 id="why-host" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Why host with {SITE.name}
          </h2>
        </Reveal>
        <FeatureGrid features={FEATURES} className="mt-8" />
      </Section>

      <Section muted labelledBy="how-host">
        <Reveal>
          <h2 id="how-host" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            How it works
          </h2>
        </Reveal>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} index={i}>
              <div className="h-full rounded-xl border border-border bg-card p-6 shadow-sm">
                <span className="text-sm font-semibold tabular-nums text-muted-foreground">Step {i + 1}</span>
                <s.icon className="mt-3 h-5 w-5 text-primary" aria-hidden />
                <h3 className="mt-3 font-semibold text-foreground">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            </Reveal>
          ))}
        </ol>
      </Section>

      <Section width="narrow" labelledBy="host-faq">
        <Reveal>
          <h2 id="host-faq" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Host questions
          </h2>
        </Reveal>
        <Faq items={FAQ} className="mt-6" />
        <p className="mt-6 text-sm text-muted-foreground">
          Read the{" "}
          <Link href="/host-terms" className="font-medium text-foreground underline underline-offset-2">
            Host Terms
          </Link>{" "}
          and{" "}
          <Link href="/cancellation-policy" className="font-medium text-foreground underline underline-offset-2">
            cancellation policies
          </Link>
          .
        </p>
      </Section>

      <CtaBand
        title="Ready to list your home?"
        body="It takes a few minutes to create a listing. We review it, and then guests can find it."
        primary={{ label: "Create a listing", href: "/dashboard/landlord/listings/new" }}
        secondary={{ label: "Questions? Contact us", href: "/contact" }}
      />
    </SiteShell>
  );
}
