import type { ReactNode } from "react";
import Link from "next/link";
import { ScrollProgress, Reveal } from "@/components/motion";
import { CtaBand } from "./cta-band";
import { GUIDES } from "./guide-cards";
import { SITE, absoluteUrl } from "@/lib/site";

export interface GuideSection {
  id: string;
  title: string;
  content: ReactNode;
}

/** Long-form guide: header, in-page contents, prose sections, related guides and a closing CTA. */
export function GuideLayout({
  path,
  eyebrow,
  title,
  description,
  sections,
  cta,
}: {
  path: string;
  eyebrow: string;
  title: string;
  description: string;
  sections: GuideSection[];
  cta: { title: string; body: string; primary: { label: string; href: string }; secondary?: { label: string; href: string } };
}) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    url: absoluteUrl(path),
    publisher: { "@type": "Organization", name: SITE.name, url: SITE.url },
  };
  const related = GUIDES.filter((g) => g.href !== path);
  return (
    <>
      <ScrollProgress />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="border-b border-border bg-gradient-to-b from-muted/70 to-background">
        <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20">
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
            <Link href="/resources" className="link-underline rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Resources
            </Link>
            <span aria-hidden className="mx-2">/</span>
            <span>{eyebrow}</span>
          </nav>
          <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">{title}</h1>
          <p className="mt-4 text-pretty text-lg text-muted-foreground">{description}</p>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <nav aria-label="In this guide" className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <p className="text-sm font-semibold text-foreground">In this guide</p>
          <ol className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="flex min-h-9 items-center gap-2 rounded-md px-2 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="tabular-nums">{i + 1}.</span> {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article className="mt-12 space-y-12">
          {sections.map((s) => (
            <Reveal key={s.id}>
              <section id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-24">
                <h2 id={`${s.id}-title`} className="text-2xl font-semibold tracking-tight text-foreground">
                  {s.title}
                </h2>
                <div className="mt-4 space-y-4 text-[16px] leading-7 text-foreground/85 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:marker:text-muted-foreground [&_strong]:text-foreground">
                  {s.content}
                </div>
              </section>
            </Reveal>
          ))}
        </article>
        <aside aria-labelledby="more-guides" className="mt-16 border-t border-border pt-8">
          <h2 id="more-guides" className="text-sm font-semibold text-muted-foreground">
            More guides
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map((g) => (
              <li key={g.href}>
                <Link
                  href={g.href}
                  className="lift flex h-full flex-col rounded-xl border border-border bg-card p-4 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="font-medium text-foreground">{g.title}</span>
                  <span className="mt-1 text-sm text-muted-foreground">{g.body}</span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      <CtaBand {...cta} className="pt-0" />
    </>
  );
}
