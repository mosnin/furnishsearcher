import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import { HousingRequestForm } from "@/components/dashboard/housing-request-form";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Post a housing request",
  description: "Tell hosts where and when you need a furnished home for a month or more, and let them reach out with a match.",
  alternates: { canonical: "/housing-request" },
};

export default function HousingRequestPage() {
  return (
    <SiteShell className="bg-muted/40">
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Can&apos;t find the right place?</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Post what you need: city, dates, budget. Hosts on {SITE.name} can see open requests and message you when they have a home that fits.
        </p>
        <div className="mt-8">
          <HousingRequestForm />
        </div>
      </div>
    </SiteShell>
  );
}
