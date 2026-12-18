import { CalendarCheck, MessageSquare, Search, ShieldCheck, SlidersHorizontal, Star, Video, Wallet } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { WordReveal, Reveal } from "@/components/motion";
import { Section } from "@/components/marketing/page-hero";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { Faq, FaqJsonLd } from "@/components/marketing/faq";
import { WaitlistForm, type WaitlistRole } from "@/components/marketing/waitlist-form";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/waitlist",
  title: "Get early access",
  description: `Join the ${SITE.name} waitlist for early access to furnished monthly stays, or to list your furnished home for mid-term guests.`,
});

const GUEST = [
  { icon: Search, title: "Search the way you think", body: "Describe the stay you want, like \"quiet 2-bed near the hospital, pets ok, under $2,500,\" and get matching homes." },
  { icon: CalendarCheck, title: "Built for 30+ day stays", body: "Monthly pricing, real availability calendars and cancellation terms written for monthly stays." },
  { icon: Video, title: "See it before you go", body: "Photos and video tours from hosts, plus reviews only from guests who completed a stay." },
];

const HOST = [
  { icon: ShieldCheck, title: "You approve every guest", body: "Review each request and message the guest before you accept. Nothing is booked without you." },
  { icon: SlidersHorizontal, title: "Your terms, stated up front", body: "Set your monthly price, deposit, minimum stay, house rules and cancellation policy." },
  { icon: Wallet, title: "Free during early access", body: "Listing is free while we are in early access. Any future fee will be shown before you commit." },
];

const FAQ = [
  {
    q: `What is ${SITE.name}?`,
    a: `${SITE.name} is a marketplace for furnished homes rented by the month, typically 30 days or longer. It is built for travel nurses, people relocating for work, corporate travelers and remote workers, and for the hosts who house them.`,
  },
  {
    q: "What happens after I join?",
    a: "You'll get a confirmation email with your place in line. We open access city by city and will email you when your invite is ready. You can then create an account with the same email address.",
  },
  {
    q: "Does it cost anything?",
    a: "Joining the waitlist is free, and so is searching and listing during early access. If we introduce any fees, they will be shown clearly before you commit to anything.",
  },
  {
    q: "What does my share link do?",
    a: "Your link lets friends and colleagues join the waitlist and records that you referred them. It does not change your place in line.",
  },
  {
    q: "Can I join as both a guest and a host?",
    a: "Yes. Choose \"Both\" and we will send you updates for both sides of the marketplace.",
  },
  {
    q: "How do I leave the waitlist?",
    a: `Use the unsubscribe link in any email from us, or email ${SITE.emails.privacy} and we will remove your details.`,
  },
];

const ROLE_PARAM: Record<string, WaitlistRole> = { guest: "guest", host: "host", both: "both" };

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string | string[]; source?: string | string[]; role?: string | string[] }>;
}) {
  const sp = await searchParams;
  const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  const refParam = first(sp.ref);
  const sourceParam = first(sp.source);
  const defaultRole = ROLE_PARAM[first(sp.role) ?? ""] ?? "guest";

  return (
    <SiteShell>
      <FaqJsonLd items={FAQ} />
      <section className="border-b border-border bg-gradient-to-b from-muted/70 to-background">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1fr_minmax(0,520px)] lg:items-center lg:gap-16 lg:px-8 lg:py-20">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">Early access</p>
            <WordReveal
              text="Furnished homes for the months in between"
              className="mt-2 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl"
            />
            <p className="mt-5 max-w-xl text-pretty text-lg text-muted-foreground">
              {SITE.name} is opening city by city. Join the waitlist to be first in line for monthly stays, or to list your furnished home for
              guests who stay 30 days or more.
            </p>
            <ul className="mt-8 hidden space-y-3 text-sm text-muted-foreground lg:block">
              <li className="flex items-center gap-3">
                <MessageSquare className="h-4 w-4 text-primary" aria-hidden />
                Message hosts and guests directly before anything is booked
              </li>
              <li className="flex items-center gap-3">
                <Star className="h-4 w-4 text-primary" aria-hidden />
                Reviews only from completed stays
              </li>
              <li className="flex items-center gap-3">
                <Wallet className="h-4 w-4 text-primary" aria-hidden />
                Free during early access
              </li>
            </ul>
          </div>
          <Reveal variant="scale">
            <WaitlistForm refParam={refParam} sourceParam={sourceParam} defaultRole={defaultRole} />
          </Reveal>
        </div>
      </section>

      <Section labelledBy="guests-title">
        <Reveal>
          <p className="text-sm font-semibold text-muted-foreground">For guests</p>
          <h2 id="guests-title" className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            A better way to find a place for a month or more
          </h2>
        </Reveal>
        <FeatureGrid features={GUEST} className="mt-8" />
      </Section>

      <Section muted labelledBy="hosts-title">
        <Reveal>
          <p className="text-sm font-semibold text-muted-foreground">For hosts</p>
          <h2 id="hosts-title" className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Mid-term guests, on your terms
          </h2>
        </Reveal>
        <FeatureGrid features={HOST} className="mt-8" />
      </Section>

      <Section width="narrow" labelledBy="faq-title">
        <Reveal>
          <h2 id="faq-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Frequently asked questions
          </h2>
        </Reveal>
        <Faq items={FAQ} className="mt-8" />
      </Section>
    </SiteShell>
  );
}
