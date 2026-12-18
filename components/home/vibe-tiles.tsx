import Link from "next/link";
import {
  Building2,
  Laptop,
  Mountain,
  PawPrint,
  Stethoscope,
  Sun,
  Trees,
  Umbrella,
  type LucideIcon,
} from "lucide-react";
import { Reveal } from "@/components/motion";
import { TAG_BY_ID } from "@/lib/taxonomy";
import { SectionHeader } from "./section-header";

export interface Vibe {
  label: string;
  blurb: string;
  href: string;
  icon: LucideIcon;
}

const tagHref = (...ids: string[]) => `/search?tags=${encodeURIComponent(ids.join(","))}`;
const label = (id: string, fallback: string) => TAG_BY_ID[id]?.label ?? fallback;

/** Curated entry points into the tag taxonomy (lib/taxonomy.ts). */
export const VIBES: Vibe[] = [
  { label: label("style:rustic", "Rustic"), blurb: "Cabins, lodges and timber homes", href: tagHref("style:rustic"), icon: Trees },
  { label: label("setting:beach", "Beach"), blurb: "Coastal condos and seaside cottages", href: tagHref("setting:beach"), icon: Umbrella },
  { label: label("setting:mountain", "Mountain"), blurb: "Ski towns and foothill retreats", href: tagHref("setting:mountain"), icon: Mountain },
  { label: label("season:snowbird", "Snowbird"), blurb: "Warm places to spend the winter", href: tagHref("season:snowbird"), icon: Sun },
  { label: label("audience:travel-nurse", "Travel nurses"), blurb: "Homes near hospitals for contracts", href: tagHref("audience:travel-nurse"), icon: Stethoscope },
  { label: label("audience:remote-work", "Remote workers"), blurb: "A desk, fast Wi-Fi and quiet", href: tagHref("audience:remote-work", "feature:workspace"), icon: Laptop },
  { label: label("setting:downtown", "Downtown"), blurb: "Walk to work, food and transit", href: tagHref("setting:downtown"), icon: Building2 },
  { label: "Pet friendly", blurb: "Bring the dog or the cat along", href: "/search?pets=1", icon: PawPrint },
];

export function VibeTiles({ vibes = VIBES }: { vibes?: Vibe[] }) {
  return (
    <section aria-labelledby="vibes-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
      <SectionHeader id="vibes-title" eyebrow="Browse by vibe" title="Start from a feeling, not a filter" />
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {vibes.map((v, i) => (
          <Reveal as="li" key={v.href} index={i}>
            <Link
              href={v.href}
              className="lift press group flex h-full min-h-[120px] flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-5"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
                <v.icon className="h-5 w-5" aria-hidden />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-foreground">{v.label}</span>
                <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{v.blurb}</span>
              </span>
            </Link>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
