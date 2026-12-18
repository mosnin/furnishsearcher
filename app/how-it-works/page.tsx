import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Mail,
  KeyRound,
  Lock,
  MessageSquare,
  ShieldCheck,
  Star,
  type LucideIcon,
} from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion";
import { SectionHeader } from "@/components/home/section-header";
import { GUEST_STEPS, HOST_STEPS, StepList } from "@/components/how-it-works";
import { WaitlistCta } from "@/components/home/waitlist-cta";
import { SITE } from "@/lib/site";
import { AudienceTabs } from "./audience-tabs";
import { Faq, type FaqItem } from "./faq";

export const metadata: Metadata = {
  title: "How it works",
  description: `How ${SITE.name} works for guests and hosts: search in plain words, message hosts, request to book, and leave reviews tied to real stays.`,
  alternates: { canonical: "/how-it-works" },
};

interface Stage {
  name: string;
  icon: LucideIcon;
  body: string;
}

/** Mirrors the booking state machine in convex/bookings.ts (ADR-004). */
const LIFECYCLE: Stage[] = [
  { name: "Requested", icon: MessageSquare, body: "The guest sends dates and a note. The host sees the request, the guest's message and any reviews from past hosts." },
  { name: "Accepted", icon: CheckCircle2, body: "The host accepts. Dates are checked against the calendar so a home cannot be double-booked." },
  { name: "Confirmed", icon: CalendarCheck, body: "The guest confirms. The dates are blocked on the host's calendar and the exact address is shared with the guest." },
  { name: "Active", icon: KeyRound, body: "The stay begins on the check-in date. Messages stay in the same conversation throughout." },
  { name: "Completed", icon: Star, body: "After check-out, guest and host have 14 days to review each other." },
];

const EXITS: { name: string; body: string }[] = [
  { name: "Declined", body: "The host turns the request down." },
  { name: "Withdrawn", body: "The guest cancels the request before it is confirmed." },
  { name: "Expired", body: "A request with no host answer expires after 48 hours." },
  { name: "Cancelled", body: "Either side cancels a confirmed stay, under the listing's cancellation policy." },
];

const SAFETY: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: ShieldCheck, title: "Listings are reviewed", body: "New listings, and edits to photos, title, description or address, are reviewed before they are public." },
  { icon: Star, title: "Reviews from real stays", body: "Only a completed booking can produce a review, and both reviews are held until both are in or the window closes." },
  { icon: Lock, title: "Your address stays private", body: "A listing's street address is shown only to the host and to guests with a confirmed booking." },
  { icon: Flag, title: "Report problems", body: "Report a listing from its page or a person from a conversation. Reports go to our team for review." },
];

const FAQ: FaqItem[] = [
  {
    q: "How do I search?",
    a: (
      <>
        Type the stay you want, like &ldquo;quiet loft for remote work in Denver under $2,500&rdquo;. We pick out the place, style, season,
        budget and needs and show them as chips you can remove or adjust. You can also use the filters on the{" "}
        <Link href="/search" className="font-medium text-primary underline-offset-4 hover:underline">
          search page
        </Link>{" "}
        directly.
      </>
    ),
  },
  {
    q: "How do payments work?",
    a: "Payment is arranged between you and your host once a booking is confirmed. Before you request, the listing shows the monthly price and any deposit or cleaning fee the host has set.",
  },
  {
    q: "What happens if the host doesn't answer?",
    a: "Booking requests expire after 48 hours without an answer, so you are never left waiting on a home you cannot plan around. You can message the host or request another home.",
  },
  {
    q: "How do cancellations work?",
    a: (
      <>
        Each listing uses one of three policies: Flexible, Moderate or Strict. The policy is shown on the listing before you request. Read the{" "}
        <Link href="/cancellation-policy" className="font-medium text-primary underline-offset-4 hover:underline">
          cancellation policies
        </Link>{" "}
        for the details.
      </>
    ),
  },
  {
    q: "Can I host and travel with the same account?",
    a: "Yes. Switch between traveling and hosting from the account menu. Your messages, profile and reviews stay with you.",
  },
  {
    q: "Who can leave a review?",
    a: "Only the guest and host of a completed stay. Each can review the other once, within 14 days of check-out.",
  },
];

export default function HowItWorksPage() {
  return (
    <SiteShell>
      <div className="border-b border-border bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <SectionHeader
            as="h1"
            eyebrow="How it works"
            title="Monthly stays, without the guesswork"
            description="Guests describe the stay they want and talk to hosts before they book. Hosts approve every request and keep their own terms."
          />
        </div>
      </div>

      <section aria-label="Steps" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div id="guests" className="scroll-mt-24" />
        <div id="hosts" className="scroll-mt-24" />
        <AudienceTabs
          guests={
            <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-foreground">Find a home that fits the month</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Search the way you talk, ask the host anything, and only commit once you have the answers.
                </p>
                <Button asChild className="press mt-5">
                  <Link href="/search">Start searching</Link>
                </Button>
              </div>
              <StepList steps={GUEST_STEPS} />
            </div>
          }
          hosts={
            <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-foreground">Host longer stays on your terms</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Set a monthly price and minimum stay, decide on every request, and keep your calendar accurate.
                </p>
                <Button asChild className="press mt-5">
                  <Link href="/list-your-property">List your property</Link>
                </Button>
              </div>
              <StepList steps={HOST_STEPS} />
            </div>
          }
        />
      </section>

      <section aria-labelledby="lifecycle-title" className="border-y border-border bg-muted/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <SectionHeader
            id="lifecycle-title"
            eyebrow="Booking lifecycle"
            title="What happens after you request"
            description="Every step posts an update to the conversation and a notification, so both sides always know where things stand."
          />
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {LIFECYCLE.map((s, i) => (
              <Reveal as="li" key={s.name} index={i}>
                <div className="relative h-full rounded-xl border border-border bg-card p-5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {i + 1}
                    </span>
                    <s.icon className="h-4 w-4 text-primary" aria-hidden />
                  </div>
                  <h3 className="mt-3 text-[15px] font-semibold text-foreground">{s.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                </div>
              </Reveal>
            ))}
          </ol>
          <div className="mt-6 rounded-xl border border-border bg-card p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <CalendarX className="h-4 w-4 text-muted-foreground" aria-hidden />
              Other ways a booking can end
            </h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {EXITS.map((e) => (
                <div key={e.name}>
                  <dt className="text-sm font-medium text-foreground">{e.name}</dt>
                  <dd className="text-sm text-muted-foreground">{e.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section aria-labelledby="safety-title" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <SectionHeader
          id="safety-title"
          eyebrow="Trust and safety"
          title="Safeguards built into every booking"
          action={
            <Button asChild variant="outline" className="press">
              <Link href="/community-guidelines">Community guidelines</Link>
            </Button>
          }
        />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {SAFETY.map((s, i) => (
            <Reveal as="li" key={s.title} index={i}>
              <div className="flex h-full gap-4 rounded-xl border border-border bg-card p-5 shadow-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                  <s.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold text-foreground">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </ul>
        <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          Never send money or personal documents to anyone who asks you to move off the platform before a booking is confirmed. Report it
          instead.
        </p>
      </section>

      <section aria-labelledby="faq-title" className="mx-auto max-w-3xl px-4 pb-16 sm:px-6 lg:px-8">
        <SectionHeader id="faq-title" eyebrow="FAQ" title="Common questions" />
        <div className="mt-6">
          <Faq items={FAQ} />
        </div>
        <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
          <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Still have a question? Email{" "}
            <a href={`mailto:${SITE.emails.support}`} className="break-words font-medium text-primary underline-offset-4 hover:underline">
              {SITE.emails.support}
            </a>
          </span>
        </p>
      </section>

      <WaitlistCta />
    </SiteShell>
  );
}
