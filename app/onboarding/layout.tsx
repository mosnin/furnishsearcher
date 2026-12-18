import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BrandLink } from "@/components/dashboard/sidebar";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Get started",
  description: `Tell us how you plan to use ${SITE.name}.`,
  robots: { index: false, follow: false },
};

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-muted/40">
      <header className="flex h-16 items-center border-b border-border bg-background px-4 sm:px-6">
        <BrandLink />
      </header>
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
