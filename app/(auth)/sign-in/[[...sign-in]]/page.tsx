import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { AuthLayout, clerkAppearance } from "@/components/home/auth-layout";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <AuthLayout title="Welcome back" subtitle={`Sign in to your ${SITE.name} account`}>
      <SignIn
        appearance={clerkAppearance}
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/dashboard"
        signUpFallbackRedirectUrl="/onboarding"
      />
    </AuthLayout>
  );
}
