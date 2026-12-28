import type { Metadata } from "next";
import { OnboardingFrame } from "./onboarding-frame";

export const metadata: Metadata = {
  title: "Get started",
  description: "Tell us how you plan to use Getaway.",
};

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <OnboardingFrame>{children}</OnboardingFrame>;
}
