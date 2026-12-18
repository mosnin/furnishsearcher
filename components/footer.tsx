import Link from "next/link";
import { Logo } from "@/components/home/logo";
import { LEGAL_DOCS } from "@/lib/legal";
import { SITE } from "@/lib/site";

interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
}

export const FOOTER_COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Search homes", href: "/search" },
      { label: "Browse cities", href: "/cities" },
      { label: "How it works", href: "/how-it-works" },
      { label: "Post a housing request", href: "/housing-request" },
      { label: "Join the waitlist", href: "/waitlist" },
    ],
  },
  {
    title: "Hosts",
    links: [
      { label: "List your property", href: "/list-your-property" },
      { label: "Host dashboard", href: "/dashboard/landlord" },
      { label: "Pricing", href: "/pricing" },
      { label: "Host terms", href: "/host-terms" },
      { label: "Cancellation policies", href: "/cancellation-policy" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Travel nurse guide", href: "/guides/travel-nurse" },
      { label: "Corporate housing guide", href: "/guides/corporate-housing" },
      { label: "Moving guide", href: "/guides/moving" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Legal center", href: "/legal" },
      ...LEGAL_DOCS.filter((d) => d.slug !== "host-terms" && d.slug !== "cancellation-policy").map((d) => ({
        label: d.title,
        href: `/${d.slug}`,
      })),
    ],
  },
];

/** Social profiles are listed only when configured; there are no placeholder links. */
function socialLinks(): FooterLink[] {
  const entries: [string, string | undefined][] = [
    ["X", process.env.NEXT_PUBLIC_SOCIAL_X],
    ["Instagram", process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM],
    ["LinkedIn", process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN],
    ["Facebook", process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK],
  ];
  return entries
    .filter((e): e is [string, string] => typeof e[1] === "string" && /^https:\/\//.test(e[1]))
    .map(([label, href]) => ({ label, href, external: true }));
}

const linkClass =
  "link-underline rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export default function Footer() {
  const year = new Date().getUTCFullYear();
  const social = socialLinks();
  return (
    <footer className="border-t border-border bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_2fr]">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{SITE.tagline}. Describe the stay you want and search homes by place, style, season and needs.</p>
            <p className="mt-4 text-sm text-muted-foreground">
              Questions?{" "}
              <a href={`mailto:${SITE.emails.support}`} className={linkClass}>
                {SITE.emails.support}
              </a>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {FOOTER_COLUMNS.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <h2 className="text-sm font-semibold text-foreground">{col.title}</h2>
                <ul className="mt-4 space-y-3">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className={linkClass}>
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-border pt-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {year} {SITE.legalEntity.replace(/\.$/, "")}. All rights reserved.
          </p>
          {social.length > 0 ? (
            <ul className="flex flex-wrap gap-4" aria-label="Social profiles">
              {social.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
