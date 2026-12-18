import { Newspaper } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { GuideCards } from "@/components/marketing/guide-cards";
import { NewsletterForm } from "@/components/marketing/newsletter-form";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/blog",
  title: "Blog",
  description: `Articles from ${SITE.name} about furnished monthly rentals, mid-term hosting and moving for work.`,
});

export default function BlogPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Blog"
        title="Notes on monthly living"
        description="We are writing our first articles on finding and hosting furnished stays of a month or more. Subscribe to get them when they are published."
      >
        <NewsletterForm source="blog" className="mt-8" />
      </PageHero>

      <Section labelledBy="blog-empty">
        <Reveal>
          <div className="rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
              <Newspaper className="h-6 w-6" aria-hidden />
            </span>
            <h2 id="blog-empty" className="mt-4 text-lg font-semibold text-foreground">
              No articles yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              In the meantime, our guides cover the questions we hear most from guests and hosts.
            </p>
          </div>
        </Reveal>
        <GuideCards className="mt-8" />
      </Section>
    </SiteShell>
  );
}
