import Link from "next/link";
import {
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  Home,
  MessageSquare,
  Sparkles,
  Star,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion";
import { SectionHeader } from "@/components/home/section-header";
import { cn } from "@/lib/utils";

export interface Step {
  title: string;
  body: string;
  icon: LucideIcon;
}

/** Product facts only: each step maps to a shipped feature. */
export const GUEST_STEPS: Step[] = [
  {
    title: "Describe your stay",
    body: "Type what you want in plain words. We read the place, style, season, budget and needs, and show them as filters you can adjust.",
    icon: Sparkles,
  },
  {
    title: "Message the host",
    body: "Ask about the neighborhood, parking or pets before you commit. Every conversation stays in your inbox.",
    icon: MessageSquare,
  },
  {
    title: "Request to book",
    body: "Send your dates. The host accepts or declines, and you confirm the stay once it is accepted.",
    icon: CalendarCheck,
  },
  {
    title: "Stay, then review",
    body: "Reviews come only from completed stays. You and the host review each other, and neither review is shown until both are in or the 14-day review window closes.",
    icon: Star,
  },
];

export const HOST_STEPS: Step[] = [
  {
    title: "List your home",
    body: "Add photos, an optional video tour, a monthly price, minimum stay, house rules and a cancellation policy. Each listing is reviewed before it goes live.",
    icon: Home,
  },
  {
    title: "Answer inquiries",
    body: "Guests message you before they request. Save quick replies for the questions you get most.",
    icon: MessageSquare,
  },
  {
    title: "Approve every request",
    body: "Nothing is booked without you. Accept or decline each request, or send a guest a special offer.",
    icon: UserCheck,
  },
  {
    title: "Keep your calendar right",
    body: "Block dates you are unavailable. Confirmed stays block their dates automatically.",
    icon: CalendarDays,
  },
];

export function StepList({ steps, className }: { steps: Step[]; className?: string }) {
  return (
    <ol className={cn("grid gap-4", className)}>
      {steps.map((s, i) => (
        <Reveal as="li" key={s.title} index={i}>
          <div className="flex h-full gap-4 rounded-xl border border-border bg-card p-5 shadow-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
              <s.icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-semibold text-muted-foreground">Step {i + 1}</p>
              <h3 className="mt-0.5 text-[15px] font-semibold text-foreground">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </div>
          </div>
        </Reveal>
      ))}
    </ol>
  );
}

/** Homepage summary of the guest and host flows. The full page is /how-it-works. */
export default function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="hiw-title" className="scroll-mt-20 bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <SectionHeader
          id="hiw-title"
          eyebrow="How it works"
          title="From first message to move-in"
          action={
            <Button asChild variant="outline" className="press">
              <Link href="/how-it-works">Read the details</Link>
            </Button>
          }
        />
        <div className="mt-8 grid gap-10 lg:grid-cols-2">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
              <ClipboardCheck className="h-5 w-5 text-primary" aria-hidden />
              For guests
            </h3>
            <StepList steps={GUEST_STEPS} className="mt-4" />
          </div>
          <div>
            <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground">
              <Home className="h-5 w-5 text-primary" aria-hidden />
              For hosts
            </h3>
            <StepList steps={HOST_STEPS} className="mt-4" />
          </div>
        </div>
      </div>
    </section>
  );
}
