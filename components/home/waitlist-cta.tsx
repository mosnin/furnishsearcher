import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Magnetic } from "@/components/motion";

/** Closing call to action band. Holds the only Magnetic CTA on the homepage. */
export function WaitlistCta() {
  return (
    <section aria-labelledby="waitlist-cta-title" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
      <div className="relative isolate overflow-hidden rounded-2xl bg-primary px-6 py-12 text-center text-primary-foreground shadow-sm sm:px-12 sm:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_80%_at_50%_0%,hsl(0_0%_100%/0.10),transparent_70%)]"
        />
        <h2 id="waitlist-cta-title" className="mx-auto max-w-2xl text-balance text-2xl font-semibold tracking-tight sm:text-3xl">
          Get early access in your city
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-primary-foreground/75">
          Join the waitlist as a guest or a host. We will email you when homes open up where you are headed.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Magnetic>
            <Link
              href="/waitlist"
              className="press inline-flex h-12 items-center gap-2 rounded-xl bg-primary-foreground px-6 text-[15px] font-semibold text-primary shadow-sm transition-colors hover:bg-primary-foreground/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
            >
              Join the waitlist
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Magnetic>
          <Link
            href="/list-your-property"
            className="link-underline inline-flex min-h-11 items-center rounded-sm text-[15px] font-medium text-primary-foreground/90 hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground"
          >
            List your property
          </Link>
        </div>
      </div>
    </section>
  );
}
