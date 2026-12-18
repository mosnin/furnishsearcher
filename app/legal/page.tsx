import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { Reveal } from "@/components/motion";
import { LEGAL_DOCS } from "@/lib/legal";
import { SITE, absoluteUrl } from "@/lib/site";

const description = `Terms, policies and notices that apply when you use ${SITE.name}.`;

export const metadata: Metadata = {
  title: "Legal center",
  description,
  alternates: { canonical: "/legal" },
  openGraph: { title: `Legal center | ${SITE.name}`, description, url: absoluteUrl("/legal") },
};

export default function LegalIndexPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Legal"
        title="Legal center"
        description={
          <>
            The agreements and policies that apply to guests, hosts and visitors. Effective {SITE.legalEffectiveDate}.
          </>
        }
      />
      <Section>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LEGAL_DOCS.map((doc, i) => (
            <Reveal as="li" key={doc.slug} index={i}>
              <Link
                href={`/${doc.slug}`}
                className="lift press group flex h-full flex-col rounded-xl border border-border bg-card p-6 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
                  <FileText className="h-5 w-5" aria-hidden />
                </span>
                <span className="mt-4 font-semibold text-foreground">{doc.title}</span>
                <span className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{doc.summary}</span>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
                  Read
                  <ArrowRight className="h-4 w-4 transition-transform duration-fast ease-standard group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </Reveal>
          ))}
        </ul>
        <p className="mt-10 text-sm text-muted-foreground">
          Questions about these documents? Email{" "}
          <a href={`mailto:${SITE.emails.legal}`} className="font-medium text-foreground underline underline-offset-2">
            {SITE.emails.legal}
          </a>
          . Privacy requests go to{" "}
          <a href={`mailto:${SITE.emails.privacy}`} className="font-medium text-foreground underline underline-offset-2">
            {SITE.emails.privacy}
          </a>
          .
        </p>
      </Section>
    </SiteShell>
  );
}
