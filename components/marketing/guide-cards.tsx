import Link from "next/link";
import { ArrowRight, Briefcase, HeartPulse, Truck } from "lucide-react";
import { Reveal } from "@/components/motion";
import { cn } from "@/lib/utils";

export const GUIDES = [
  {
    href: "/guides/travel-nurse",
    title: "Travel nurse housing guide",
    body: "How to find and evaluate furnished housing for a 13-week contract, and what to ask a host before you commit.",
    icon: HeartPulse,
  },
  {
    href: "/guides/corporate-housing",
    title: "Corporate housing guide",
    body: "For employees on assignment and the people who arrange their housing: budgets, lease terms and paperwork.",
    icon: Briefcase,
  },
  {
    href: "/guides/moving",
    title: "Relocation guide",
    body: "Using a furnished monthly rental as a base while you learn a new city and look for a permanent home.",
    icon: Truck,
  },
] as const;

/** Cards linking to the long-form guides. */
export function GuideCards({ className }: { className?: string }) {
  return (
    <ul className={cn("grid gap-4 md:grid-cols-3", className)}>
      {GUIDES.map((g, i) => (
        <Reveal as="li" key={g.href} index={i}>
          <Link
            href={g.href}
            className="lift press group flex h-full flex-col rounded-xl border border-border bg-card p-6 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
              <g.icon className="h-5 w-5" aria-hidden />
            </span>
            <span className="mt-4 font-semibold text-foreground">{g.title}</span>
            <span className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{g.body}</span>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
              Read the guide
              <ArrowRight className="h-4 w-4 transition-transform duration-fast ease-standard group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        </Reveal>
      ))}
    </ul>
  );
}
