import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ScrollProgress } from "@/components/motion";
import { LEGAL_DOCS, type LegalSlug } from "@/lib/legal";
import { SITE, absoluteUrl } from "@/lib/site";
import { cn } from "@/lib/utils";

export interface LegalSection {
  /** Anchor id, used by the table of contents. */
  id: string;
  title: string;
  content: ReactNode;
}

/** Metadata for a legal page: title, description, canonical and Open Graph. */
export function legalMetadata(slug: LegalSlug, description?: string): Metadata {
  const doc = LEGAL_DOCS.find((d) => d.slug === slug)!;
  const desc = description ?? `${doc.title} for ${SITE.name}. ${doc.summary}`;
  return {
    title: doc.title,
    description: desc,
    alternates: { canonical: `/${slug}` },
    openGraph: { type: "article", title: `${doc.title} | ${SITE.name}`, description: desc, url: absoluteUrl(`/${slug}`) },
  };
}

/**
 * Shared layout for legal documents: title, effective date, numbered sections,
 * a table of contents (sticky on desktop, collapsible on mobile), a reading
 * progress bar, print-friendly styles and links to related policies.
 */
export function LegalDocument({
  slug,
  title,
  intro,
  sections,
  effectiveDate = SITE.legalEffectiveDate,
}: {
  slug: LegalSlug;
  title?: string;
  intro?: ReactNode;
  sections: LegalSection[];
  effectiveDate?: string;
}) {
  const doc = LEGAL_DOCS.find((d) => d.slug === slug);
  const heading = title ?? doc?.title ?? "";
  const related = LEGAL_DOCS.filter((d) => d.slug !== slug);

  const toc = (
    <ol className="space-y-1 text-sm">
      {sections.map((s, i) => (
        <li key={s.id}>
          <a
            href={`#${s.id}`}
            className="flex min-h-9 items-start gap-2 rounded-md px-2 py-1.5 text-muted-foreground transition-colors duration-fast hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="w-5 shrink-0 tabular-nums text-muted-foreground/80">{i + 1}.</span>
            <span>{s.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="print:text-black">
      <div className="print:hidden">
        <ScrollProgress />
      </div>
      <header className="border-b border-border bg-gradient-to-b from-muted/70 to-background print:border-0 print:bg-none">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 print:px-0 print:py-4">
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground print:hidden">
            <Link href="/legal" className="link-underline rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Legal
            </Link>
            <span aria-hidden className="mx-2">/</span>
            <span aria-current="page">{heading}</span>
          </nav>
          <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{heading}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Effective date: <time>{effectiveDate}</time>
            <span aria-hidden className="mx-2">·</span>
            {SITE.legalEntity}
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:px-8 print:block print:px-0">
        <aside className="print:hidden">
          <details className="group mb-8 rounded-xl border border-border bg-card shadow-sm lg:hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              On this page
              <ChevronDown aria-hidden className="h-4 w-4 text-muted-foreground transition-transform duration-base ease-standard group-open:rotate-180" />
            </summary>
            <nav aria-label="Table of contents" className="border-t border-border p-2">
              {toc}
            </nav>
          </details>
          <nav aria-label="Table of contents" className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto pb-6 lg:block">
            <p className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">On this page</p>
            <div className="mt-3">{toc}</div>
          </nav>
        </aside>

        <article className="min-w-0 max-w-3xl">
          {intro ? <div className="space-y-4 text-[15px] leading-7 text-foreground/90">{intro}</div> : null}
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-24 border-t border-border pt-8 first:border-0 [&:not(:first-child)]:mt-10 print:break-inside-avoid-page">
              <h2 id={`${s.id}-title`} className="text-xl font-semibold tracking-tight text-foreground">
                <span className="mr-2 tabular-nums text-muted-foreground">{i + 1}.</span>
                {s.title}
              </h2>
              <div className="mt-4 space-y-4 text-[15px] leading-7 text-foreground/90">{s.content}</div>
            </section>
          ))}

          <section aria-labelledby="related-policies" className="mt-14 rounded-xl border border-border bg-muted/40 p-6 print:hidden">
            <h2 id="related-policies" className="font-semibold text-foreground">
              Related policies
            </h2>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {related.map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/${d.slug}`}
                    className="group flex min-h-11 items-center justify-between gap-3 rounded-lg bg-card px-3 py-2 text-sm text-foreground shadow-sm ring-1 ring-border transition-colors duration-fast hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {d.title}
                    <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-fast group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
      </div>
    </div>
  );
}

/* ---------- Typography helpers for legal text ---------- */

export function P({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

export function H3({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h3 id={id} className="scroll-mt-24 pt-2 text-base font-semibold text-foreground">
      {children}
    </h3>
  );
}

export function UL({ items, ordered = false }: { items: ReactNode[]; ordered?: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={cn("space-y-2 pl-5", ordered ? "list-decimal" : "list-disc", "marker:text-muted-foreground")}>
      {items.map((item, i) => (
        <li key={i} className="pl-1">
          {item}
        </li>
      ))}
    </Tag>
  );
}

/** Emphasized notice block (e.g. arbitration, disclaimers). */
export function Notice({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-border bg-muted/50 p-4 font-medium text-foreground print:border-black">{children}</div>;
}

export function Caps({ children }: { children: ReactNode }) {
  return <p className="uppercase tracking-[0.01em]">{children}</p>;
}

/** Internal link styled for legal body text. */
export function L({ href, children }: { href: string; children: ReactNode }) {
  const external = /^(https?:|mailto:)/.test(href);
  const cls = "font-medium text-primary underline underline-offset-2 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm";
  return external ? (
    <a href={href} className={cls} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

export function Mail({ to }: { to: string }) {
  return <L href={`mailto:${to}`}>{to}</L>;
}

/**
 * Responsive table for legal content: a real table from `sm` up (and in print),
 * stacked cards on narrow screens where 3–4 text-heavy columns cannot fit.
 * The first cell of each row is the card title; other cells are labelled by `head`.
 */
export function LegalTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <>
      <ul className="space-y-3 sm:hidden print:hidden">
        {rows.map((r, i) => (
          <li key={i} className="rounded-xl border border-border bg-card p-4 text-sm">
            <p className="font-semibold text-foreground">{r[0]}</p>
            <dl className="mt-3 space-y-2.5">
              {r.slice(1).map((c, j) => (
                <div key={j}>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{head[j + 1]}</dt>
                  <dd className="mt-0.5 text-foreground/90">{c}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <LegalTableWide head={head} rows={rows} />
    </>
  );
}

function LegalTableWide({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="hidden overflow-x-auto sm:block print:block">
      <table className="w-full min-w-[560px] border-collapse overflow-hidden rounded-xl text-left text-sm ring-1 ring-border">
        <thead className="bg-muted/60">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="border-b border-border px-3 py-2.5 font-semibold text-foreground">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="align-top even:bg-muted/20">
              {r.map((c, j) => (
                <td key={j} className="border-b border-border px-3 py-2.5 text-foreground/90">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
