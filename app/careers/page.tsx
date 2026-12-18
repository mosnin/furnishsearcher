import Link from "next/link";
import { Mail } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/careers",
  title: "Careers",
  description: `Careers at ${SITE.name}. We are not hiring yet, but we would like to hear from you.`,
});

export default function CareersPage() {
  const subject = encodeURIComponent("Careers");
  return (
    <SiteShell>
      <PageHero
        eyebrow="Careers"
        title="We're not hiring yet"
        description={`${SITE.name} is a small, early team. We do not have open roles right now, and we will list them here when we do.`}
      />
      <Section width="narrow">
        <Reveal>
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
              <Mail className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 text-xl font-semibold text-foreground">Get in touch anyway</h2>
            <p className="mt-2 text-muted-foreground">
              If you care about housing, marketplaces or the people who move for work, and you think you could help, send us a short note
              about yourself and a link to your work. We read everything, and we will keep your details only for as long as needed to consider
              you for future roles, as described in our{" "}
              <Link href="/privacy" className="font-medium text-foreground underline underline-offset-2">
                Privacy Policy
              </Link>
              .
            </p>
            <a
              href={`mailto:${SITE.emails.support}?subject=${subject}`}
              className="press mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition-colors duration-fast hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Email us
            </a>
          </div>
        </Reveal>
      </Section>
    </SiteShell>
  );
}
