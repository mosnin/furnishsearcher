import Link from "next/link";
import { CalendarClock, Check, FileText, MessageSquareText, ShieldCheck, UserCheck, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion";
import { SectionHeader } from "@/components/home/section-header";

export interface HostPoint {
  icon: LucideIcon;
  title: string;
  body: string;
}

/**
 * Host value proposition. Capability statements only: no competitor names,
 * no numeric claims, nothing the product does not do today.
 */
export const HOST_POINTS: HostPoint[] = [
  {
    icon: CalendarClock,
    title: "Made for monthly stays",
    body: "Price by the month and set a minimum stay, so you host fewer, longer stays with less turnover.",
  },
  {
    icon: UserCheck,
    title: "You approve every guest",
    body: "Guests request; you decide. Read their message and their reviews from past hosts before you accept.",
  },
  {
    icon: FileText,
    title: "Your terms, stated up front",
    body: "House rules, cancellation policy, deposit and cleaning fee are shown to guests before they request.",
  },
  {
    icon: MessageSquareText,
    title: "Less back-and-forth",
    body: "Guests describe what they need when they search, and quick replies cover the questions you get most.",
  },
];

const GUEST_SAFETY = [
  "Reviews come only from completed stays",
  "Every listing is reviewed before it goes live",
  "Report a listing from its page, or a user from a conversation",
  "Exact address shared only after a confirmed booking",
];

export default function TrustSection() {
  return (
    <section aria-labelledby="hosts-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
        <div>
          <SectionHeader
            id="hosts-title"
            eyebrow="For hosts"
            title="Hosting built around longer stays"
            description="Typical short-term platforms are tuned for weekend turnover. Monthly guests need different tools, and so do the people who host them."
          />
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button asChild className="press">
              <Link href="/list-your-property">List your property</Link>
            </Button>
            <Button asChild variant="outline" className="press">
              <Link href="/how-it-works#hosts">How hosting works</Link>
            </Button>
          </div>

          <div className="mt-10 rounded-xl border border-border bg-card p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
              <ShieldCheck className="h-5 w-5 text-primary" aria-hidden />
              Trust for both sides
            </h3>
            <ul className="mt-3 space-y-2">
              {GUEST_SAFETY.map((t) => (
                <li key={t} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <ul className="grid gap-4 sm:grid-cols-2">
          {HOST_POINTS.map((p, i) => (
            <Reveal as="li" key={p.title} index={i}>
              <div className="h-full rounded-xl border border-border bg-card p-5 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
                  <p.icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-foreground">{p.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
