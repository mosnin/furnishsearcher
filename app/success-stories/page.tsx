import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { InboundForm } from "@/components/marketing/inbound-form";
import { STORY_FIELDS } from "@/components/marketing/form-configs";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/success-stories",
  title: "Stories",
  description: `Stories from guests and hosts on ${SITE.name}. Share yours.`,
  noindex: true,
});

export default function SuccessStoriesPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Stories"
        title="Stories are coming soon"
        description={`We only publish stories from real guests and hosts, with their permission. We are just getting started, so there are none to show yet.`}
      />
      <Section>
        <div className="grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)]">
          <Reveal>
            <div className="rounded-xl border border-dashed border-border bg-card p-6 text-center lg:text-left">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary lg:mx-0">
                <MessagesSquare className="h-6 w-6" aria-hidden />
              </span>
              <h2 className="mt-4 font-semibold text-foreground">Share your experience</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Stayed or hosted with {SITE.name}? Tell us how it went. We will ask before publishing anything, and you can choose to keep it
                as private feedback.
              </p>
              <p className="mt-4 text-sm text-muted-foreground">
                Not a member yet?{" "}
                <Link href="/waitlist" className="font-medium text-foreground underline underline-offset-2">
                  Join the waitlist
                </Link>
                .
              </p>
            </div>
          </Reveal>
          <Reveal index={1}>
            <InboundForm
              kind="contact"
              fields={STORY_FIELDS}
              extraMeta={{ topic: "story" }}
              defaultSubject="Guest or host story"
              submitLabel="Share my story"
              successTitle="Thank you for sharing"
              successBody="We read every story. If you said we may contact you, we'll be in touch before anything is published."
            />
          </Reveal>
        </div>
      </Section>
    </SiteShell>
  );
}
