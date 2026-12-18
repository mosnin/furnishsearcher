import Link from "next/link";
import { Building2, LifeBuoy, Mail, Newspaper, ShieldAlert } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Reveal } from "@/components/motion";
import { PageHero, Section } from "@/components/marketing/page-hero";
import { InboundForm } from "@/components/marketing/inbound-form";
import { CONTACT_FIELDS } from "@/components/marketing/form-configs";
import { pageMetadata } from "@/components/marketing/seo";
import { SITE } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/contact",
  title: "Contact us",
  description: `Get in touch with the ${SITE.name} team about your account, a listing, a booking, partnerships or press.`,
});


const CHANNELS = [
  { icon: LifeBuoy, title: "Support", body: "Accounts, listings and bookings", email: SITE.emails.support },
  { icon: ShieldAlert, title: "Trust and safety", body: "Report fraud, discrimination or unsafe conduct", email: SITE.emails.trust },
  { icon: Mail, title: "Privacy", body: "Access, deletion and other privacy requests", email: SITE.emails.privacy },
];

export default function ContactPage() {
  return (
    <SiteShell>
      <PageHero
        eyebrow="Contact"
        title="How can we help?"
        description="Send us a message and a person on our team will reply by email. We aim to reply within one business day."
      />
      <Section>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Reveal>
            <h2 className="sr-only">Send a message</h2>
            <InboundForm
              kind="contact"
              fields={CONTACT_FIELDS}
              submitLabel="Send message"
              successTitle="Message sent"
              successBody="Thanks for reaching out. We'll reply to the email address you provided, and we aim to do so within one business day."
            />
          </Reveal>
          <aside aria-labelledby="channels-title" className="space-y-4">
            <h2 id="channels-title" className="text-sm font-semibold text-muted-foreground">
              Other ways to reach us
            </h2>
            <ul className="space-y-3">
              {CHANNELS.map((c, i) => (
                <Reveal as="li" key={c.title} index={i}>
                  <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
                        <c.icon className="h-4 w-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">{c.title}</p>
                        <p className="text-sm text-muted-foreground">{c.body}</p>
                        <a
                          href={`mailto:${c.email}`}
                          className="mt-1 inline-flex min-h-11 items-center break-all text-sm font-medium text-primary underline-offset-4 hover:underline sm:min-h-0"
                        >
                          {c.email}
                        </a>
                      </div>
                    </div>
                  </div>
                </Reveal>
              ))}
            </ul>
            <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <Building2 className="h-4 w-4" aria-hidden /> Hosts and partners
              </p>
              <p className="mt-1">
                Looking to list a property? Start at{" "}
                <Link href="/list-your-property" className="font-medium text-foreground underline underline-offset-2">
                  List your property
                </Link>
                . Partnership inquiries can use the{" "}
                <Link href="/affiliates" className="font-medium text-foreground underline underline-offset-2">
                  partner form
                </Link>
                .
              </p>
              <p className="mt-3 flex items-center gap-2 font-medium text-foreground">
                <Newspaper className="h-4 w-4" aria-hidden /> Press
              </p>
              <p className="mt-1">
                Journalists can reach us through the{" "}
                <Link href="/press" className="font-medium text-foreground underline underline-offset-2">
                  press page
                </Link>
                .
              </p>
            </div>
          </aside>
        </div>
      </Section>
    </SiteShell>
  );
}
