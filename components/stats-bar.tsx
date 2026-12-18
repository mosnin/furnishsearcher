import { BadgeCheck, CalendarRange, MessageSquare, Sparkles, type LucideIcon } from "lucide-react";

export interface Capability {
  icon: LucideIcon;
  title: string;
  body: string;
}

/**
 * What the product does, stated plainly. This replaces the old numeric
 * "stats" strip: no counts, rankings or awards are shown anywhere.
 */
export const CAPABILITIES: Capability[] = [
  { icon: Sparkles, title: "Search in plain words", body: "Place, style, season and budget from one sentence" },
  { icon: MessageSquare, title: "Talk to hosts directly", body: "Message before you request to book" },
  { icon: CalendarRange, title: "Built for monthly stays", body: "Monthly prices and minimum stays up front" },
  { icon: BadgeCheck, title: "Reviews from real stays", body: "Only completed bookings can leave a review" },
];

export default function StatsBar({ items = CAPABILITIES }: { items?: Capability[] }) {
  return (
    <section aria-label="What you can do here" className="border-b border-border bg-background">
      <ul className="mx-auto grid max-w-7xl grid-cols-1 gap-x-6 gap-y-5 px-4 py-8 min-[480px]:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        {items.map((c) => (
          <li key={c.title} className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
              <c.icon className="h-4 w-4" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">{c.title}</span>
              <span className="block text-sm text-muted-foreground">{c.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
