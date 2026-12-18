import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WordReveal } from "@/components/motion";
import { IntentSearch } from "@/components/search/intent-search";
import { SITE } from "@/lib/site";

export const HERO_EXAMPLES = [
  "rustic winter cabin in Arizona",
  "pet friendly 2 bed near hospitals in Houston",
  "quiet loft for remote work in Denver under $2,500",
  "beach condo for snowbirds in Florida",
] as const;

export const exampleHref = (q: string) => `/search?q=${encodeURIComponent(q)}`;

/** Homepage hero: one revealed headline, the intent search and example queries. */
export default function Hero() {
  return (
    <section aria-label="Search furnished monthly rentals" className="relative isolate overflow-hidden bg-primary text-primary-foreground">
      {/* Soft light falloff; decorative only. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_80%_0%,hsl(0_0%_100%/0.10),transparent_70%),radial-gradient(50%_60%_at_0%_100%,hsl(0_0%_100%/0.06),transparent_70%)]"
      />
      <div className="mx-auto max-w-4xl px-4 pb-16 pt-14 text-center sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
        <p className="text-sm font-medium text-primary-foreground/70">{SITE.tagline}</p>
        <WordReveal
          text="Describe the stay you want. We'll find the home."
          className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl"
        />
        <p className="mx-auto mt-5 max-w-2xl text-pretty text-base text-primary-foreground/75 sm:text-lg">
          Type it the way you would say it: the place, the style, the season and what you need. We turn it into filters
          you can see and adjust.
        </p>

        <div className="mx-auto mt-8 max-w-2xl text-left">
          <IntentSearch variant="hero" />
        </div>

        <div className="mx-auto mt-6 max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-wide text-primary-foreground/60">Try one of these</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2">
            {HERO_EXAMPLES.map((q, i) => (
              <li key={q} className="chip-in" style={{ ["--i" as string]: i + 4 }}>
                <Link
                  href={exampleHref(q)}
                  className="press inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-4 text-sm text-primary-foreground transition-colors hover:bg-primary-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground sm:min-h-9"
                >
                  {q}
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-70" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
