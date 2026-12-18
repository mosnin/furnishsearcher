import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarCheck, MessageSquare, Sparkles, Star } from "lucide-react";
import { BrandMark, Logo } from "@/components/home/logo";
import { SITE } from "@/lib/site";

const POINTS = [
  { icon: Sparkles, text: "Describe the stay you want and see it as filters you can adjust" },
  { icon: MessageSquare, text: "Message hosts directly before you request to book" },
  { icon: CalendarCheck, text: "Hosts approve each request, so plans are clear on both sides" },
  { icon: Star, text: "Reviews come only from completed stays" },
];

/** Split layout for Clerk sign-in / sign-up: brand panel (lg+) and a centered form. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-background">
      <aside className="relative hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_100%_0%,hsl(0_0%_100%/0.10),transparent_70%)]"
        />
        <Link
          href="/"
          className="relative flex w-fit items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground"
        >
          <BrandMark inverted />
          <span className="text-[17px] font-semibold tracking-tight">{SITE.name}</span>
        </Link>
        <div className="relative">
          <h2 className="text-balance text-3xl font-semibold tracking-tight">{SITE.tagline}</h2>
          <ul className="mt-8 space-y-5">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-primary-foreground/85">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/10">
                  <p.icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="pt-1 text-[15px] leading-snug">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-primary-foreground/60">
          &copy; {new Date().getUTCFullYear()} {SITE.legalEntity}
        </p>
      </aside>

      <main id="main" className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </div>
          <div className="mb-6 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex justify-center">{children}</div>
          <p className="mt-8 text-center text-xs text-muted-foreground">
            By continuing you agree to the{" "}
            <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}

/** Clerk appearance mapped onto design tokens (no raw hex). */
export const clerkAppearance = {
  variables: {
    colorPrimary: "hsl(221 64% 16%)",
    colorText: "hsl(222 47% 11%)",
    colorTextSecondary: "hsl(215 16% 47%)",
    borderRadius: "0.75rem",
    fontFamily: "inherit",
  },
  elements: {
    rootBox: "w-full",
    cardBox: "w-full shadow-none",
    card: "w-full rounded-xl border border-border bg-card shadow-sm",
    header: "hidden",
    formButtonPrimary: "h-11 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90",
    socialButtonsBlockButton: "h-11 rounded-xl border border-input",
    formFieldInput: "h-11 rounded-xl",
    footerActionLink: "font-medium text-primary hover:text-primary/80",
    formFieldErrorText: "text-xs text-destructive",
  },
} as const;
