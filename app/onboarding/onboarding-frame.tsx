import Link from "next/link";
import type { ReactNode } from "react";
import { AuthSky } from "@/components/auth-sky";
import { Brand } from "@/components/brand";
import { SkipLink } from "@/components/skip-link";
import wizard from "@/components/onboardingwizard.module.css";

/** Onboarding chrome: the public header geometry with only the mark. */
export function OnboardingFrame({ children }: { children: ReactNode }) {
  return (
    <div className="getaway-auth getaway-onboarding">
      <AuthSky />
      <SkipLink />
      <header className={wizard.header}>
        <Link href="/" aria-label="Getaway home">
          <Brand size={34} />
        </Link>
      </header>
      <div className="getaway-onboarding-card">{children}</div>
    </div>
  );
}
