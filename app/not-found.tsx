import type { Metadata } from "next";
import Link from "next/link";
import { Compass } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

const SUGGESTIONS = [
  { label: "Search homes", href: "/search" },
  { label: "Browse cities", href: "/cities" },
  { label: "How it works", href: "/how-it-works" },
  { label: "List your property", href: "/list-your-property" },
];

export default function NotFound() {
  return (
    <SiteShell>
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center sm:py-32">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary">
          <Compass className="h-6 w-6" aria-hidden />
        </span>
        <p className="mt-6 text-sm font-semibold text-muted-foreground">404</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">We can&apos;t find that page</h1>
        <p className="mt-3 text-muted-foreground">The link may be broken, or the page may have moved. These might help:</p>
        <div className="mt-8 flex flex-col gap-2 sm:flex-row">
          <Button asChild className="press">
            <Link href="/">Go to the homepage</Link>
          </Button>
          <Button asChild variant="outline" className="press">
            <Link href="/search">Search homes</Link>
          </Button>
        </div>
        <nav aria-label="Helpful links" className="mt-10 w-full border-t border-border pt-6">
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            {SUGGESTIONS.map((s) => (
              <li key={s.href}>
                <Link href={s.href} className="link-underline inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground sm:min-h-0">
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </SiteShell>
  );
}
