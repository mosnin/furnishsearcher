import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Magnetic } from "@/components/motion";
import { cn } from "@/lib/utils";

interface CtaLink {
  label: string;
  href: string;
}

/** Navy closing call-to-action band. `magnetic` should be used on at most one band per page. */
export function CtaBand({
  title,
  body,
  primary,
  secondary,
  magnetic = false,
  className,
}: {
  title: string;
  body?: string;
  primary: CtaLink;
  secondary?: CtaLink;
  magnetic?: boolean;
  className?: string;
}) {
  const primaryLink = (
    <Link
      href={primary.href}
      className="press inline-flex h-12 items-center gap-2 rounded-xl bg-primary-foreground px-6 text-[15px] font-semibold text-primary shadow-sm transition-colors duration-fast hover:bg-primary-foreground/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
    >
      {primary.label}
      <ArrowRight className="h-4 w-4" aria-hidden />
    </Link>
  );
  return (
    <section className={cn("px-4 py-14 sm:px-6 sm:py-20 lg:px-8", className)}>
      <div className="relative isolate mx-auto max-w-6xl overflow-hidden rounded-2xl bg-primary px-6 py-12 text-center text-primary-foreground shadow-sm sm:px-12 sm:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_80%_at_50%_0%,hsl(0_0%_100%/0.10),transparent_70%)]"
        />
        <h2 className="mx-auto max-w-2xl text-balance text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
        {body ? <p className="mx-auto mt-3 max-w-xl text-pretty text-primary-foreground/75">{body}</p> : null}
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {magnetic ? <Magnetic>{primaryLink}</Magnetic> : primaryLink}
          {secondary ? (
            <Link
              href={secondary.href}
              className="link-underline inline-flex min-h-11 items-center rounded-sm text-[15px] font-medium text-primary-foreground/90 hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground"
            >
              {secondary.label}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
