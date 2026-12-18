import { Briefcase, HeartPulse, Megaphone, Users } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { FeatureGrid } from "@/components/marketing/feature-grid";
import { InboundForm } from "@/components/marketing/inbound-form";
import { AFFILIATE_FIELDS } from "@/components/marketing/form-configs";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/affiliates",
  title: "Partners",
  description: `Work with ${SITE.name}: staffing agencies, relocation teams, employers and creators who help people find furnished monthly housing.`,
});

const WHO = [
  { icon: HeartPulse, title: "Healthcare staffing agencies", body: "Help travelers find furnished housing near their assignments." },
  { icon: Briefcase, title: "Relocation and HR teams", body: "Give employees on assignment or relocating a place to land." },
  { icon: Users, title: "Property managers", body: "List furnished units that suit stays of a month or more." },
  { icon: Megaphone, title: "Creators and communities", body: "Share resources with audiences who move for work." },
];


export default function AffiliatesPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Partners"
        title="Partner with us"
        description={`We are looking for organizations that help people move for work. Our partner program is not open yet; tell us about yourself and we will reach out as it takes shape.`}
      />
      <Section labelledBy="who-title">
        <Reveal>
          <h2 id="who-title" className="text-2xl font-semibold tracking-tight text-foreground">
            Who we want to work with
          </h2>
        </Reveal>
        <FeatureGrid features={WHO} columns={4} className="mt-6" />
      </Section>
      <Section muted width="narrow" labelledBy="apply-title">
        <Reveal>
          <h2 id="apply-title" className="text-2xl font-semibold tracking-tight text-foreground">
            Register your interest
          </h2>
          <p className="mt-2 text-muted-foreground">
            We read every submission. There is no commitment on either side, and we will tell you clearly what any partnership involves before
            you agree to anything.
          </p>
        </Reveal>
        <InboundForm
          kind="affiliate"
          fields={AFFILIATE_FIELDS}
          submitLabel="Submit"
          successTitle="Thanks for your interest"
          successBody="We've received your details and will be in touch by email."
          className="mt-6"
        />
      </Section>
    </SiteShell>
  );
}
