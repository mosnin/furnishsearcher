import { CalendarRange, Compass, Handshake, MessageSquareText, Scale, ShieldCheck } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { CtaBand } from "@/components/marketing/cta-band";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/about",
  title: "About",
  description: `Why we are building ${SITE.name}: a simpler, fairer way to find and host furnished homes for stays of a month or more.`,
});

const PRINCIPLES = [
  { icon: Compass, title: "Search by intent", body: "People think in terms of the stay they need, not in filter panels. You can describe it in a sentence and we do the matching." },
  { icon: CalendarRange, title: "Made for monthly stays", body: "Pricing, calendars, cancellation policies and reviews are designed around stays of 30 days or more, not weekends." },
  { icon: Handshake, title: "Fair to hosts", body: "Hosts approve every guest, set their own terms, and talk to guests before anything is booked." },
  { icon: ShieldCheck, title: "Honest by default", body: "No fake reviews, no inflated numbers, and any fee is shown before you commit to it." },
  { icon: Scale, title: "Fair housing", body: "Everyone deserves equal access to housing. Our nondiscrimination policy applies to every listing and message." },
  { icon: MessageSquareText, title: "People first", body: "Messages, reports and accessibility requests are read by people on our team." },
];

export default function AboutPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="About"
        title="A better home base for the months in between"
        description={`Every year, people move for a few months at a time: a nurse on a 13-week contract, an engineer on assignment, a family between homes. ${SITE.name} exists to make that easier for them and for the hosts who welcome them.`}
      />

      <Section width="narrow" labelledBy="why-title">
        <Reveal>
          <h2 id="why-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Why we are building this
          </h2>
          <div className="mt-6 space-y-5 text-[17px] leading-8 text-foreground/85">
            <p>
              Short-term rental sites are built for vacations, and traditional leases are built for a year. Stays of one to twelve months fall in
              between, and the tools for them have not kept up: searches that only understand a city and a price, listings that leave out what
              matters for a long stay, and terms that are unclear until it is too late.
            </p>
            <p>
              We are building a marketplace that starts from what you are actually looking for. Describe the stay you want, in your own words,
              and we will match homes by place, style, season and the things you need. Hosts get the control they want over who stays and on
              what terms, with clear policies and tools for messaging, calendars and reviews from verified stays.
            </p>
            <p>
              We are early. We are opening city by city, and we would rather grow slowly and earn trust than make claims we cannot back up.
            </p>
          </div>
        </Reveal>
      </Section>

      <Section muted labelledBy="principles-title">
        <Reveal>
          <h2 id="principles-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            What we believe
          </h2>
        </Reveal>
        <FeatureGrid features={PRINCIPLES} className="mt-8" />
      </Section>

      <CtaBand
        title="Be one of the first to try it"
        body="Join the waitlist as a guest or a host, and we will let you know when we open in your city."
        primary={{ label: "Get early access", href: "/waitlist" }}
        secondary={{ label: "Contact us", href: "/contact" }}
      />
    </SiteShell>
  );
}
