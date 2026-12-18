import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import wizard from "@/components/onboardingwizard.module.css";

/** Onboarding chrome: the public header geometry with only the mark. */
export function OnboardingFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className={wizard.header}>
        <Link href="/" aria-label="globe home">
          <Brand size={34} />
        </Link>
      </header>
      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}
