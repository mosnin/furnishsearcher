import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { InboundForm } from "@/components/marketing/inbound-form";
import { PRESS_FIELDS } from "@/components/marketing/form-configs";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/press",
  title: "Press",
  description: `Press information and media contact for ${SITE.name}, a marketplace for furnished monthly rentals.`,
});

const FACTS: { term: string; detail: string }[] = [
  { term: "Company", detail: SITE.legalEntity },
  { term: "What we do", detail: "An online marketplace connecting hosts of furnished homes with guests for stays of 30 days or more." },
  { term: "Who it serves", detail: "Travel nurses and other traveling professionals, people relocating, corporate travelers, remote workers, and the hosts who house them." },
  { term: "How search works", detail: "Guests describe the stay they want in plain language; the search reads location, home type, budget, size, pets and style from the description and matches listings." },
  { term: "Status", detail: "Early access. We are opening city by city through a waitlist." },
];

export default function PressPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Press"
        title="Press and media"
        description="Working on a story about housing for traveling professionals, relocation or mid-term rentals? We are happy to help with background, data from our platform where we have it, and interviews."
      />
      <Section>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Reveal>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Fact sheet</h2>
            <dl className="mt-6 divide-y divide-border rounded-xl border border-border bg-card shadow-sm">
              {FACTS.map((f) => (
                <div key={f.term} className="grid gap-1 px-5 py-4 sm:grid-cols-[140px_1fr] sm:gap-4">
                  <dt className="text-sm font-medium text-muted-foreground">{f.term}</dt>
                  <dd className="text-sm text-foreground">{f.detail}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 text-sm text-muted-foreground">
              Logos and product screenshots are available on request. Please do not alter the {SITE.name} name or logo, or imply an endorsement
              without our written permission.
            </p>
          </Reveal>
          <Reveal index={1}>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Media inquiries</h2>
            <p className="mt-2 text-muted-foreground">Tell us about your story and deadline and we will get back to you.</p>
            <InboundForm
              kind="press"
              fields={PRESS_FIELDS}
              submitLabel="Send inquiry"
              successTitle="Inquiry received"
              successBody="Thanks. We'll reply by email, and we'll keep your deadline in mind."
              className="mt-6"
            />
          </Reveal>
        </div>
      </Section>
    </SiteShell>
  );
}
