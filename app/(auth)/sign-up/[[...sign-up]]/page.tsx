import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";
import { AuthLayout, clerkAppearance } from "@/components/home/auth-layout";
import { RefCapture } from "@/components/ref-capture";

export const metadata: Metadata = {
  title: "Create an account",
  robots: { index: false, follow: false },
};

export default function SignUpPage() {
  return (
    <AuthLayout title="Create your account" subtitle="Travel, host, or both. You can switch any time.">
      <RefCapture />
      <SignUp
        appearance={clerkAppearance}
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/onboarding"
        signInFallbackRedirectUrl="/dashboard"
      />
    </AuthLayout>
  );
}
