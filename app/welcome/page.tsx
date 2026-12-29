"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { OnboardingFrame } from "@/app/onboarding/onboarding-frame";
import { WelcomeSequence } from "@/components/welcome/welcome-sequence";

export default function WelcomePage() {
  const router = useRouter();
  const finish = useCallback(() => router.replace("/"), [router]);
  return (
    <OnboardingFrame>
      <WelcomeSequence onFinish={finish} />
    </OnboardingFrame>
  );
}
