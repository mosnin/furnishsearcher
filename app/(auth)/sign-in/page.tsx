import type { Metadata } from "next";
import { previewOnly } from "@/lib/preview-services";
import { AuthFrame } from "@/components/auth-frame";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Log in" };

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[]; ref?: string | string[] }>;
}) {
  const params = await searchParams;
  const first = (value?: string | string[]) =>
    Array.isArray(value) ? value[0] : value;
  return (
    <AuthFrame
      returnTo={first(params.redirect)}
      referralCode={first(params.ref)}
      title="Welcome back."
      description={previewOnly ? "Log in with your email and password." : "Log in with a code sent to your email."}
    >
      <AuthForm
        mode="sign-in"
        returnTo={first(params.redirect)}
        referralCode={first(params.ref)}
      />
    </AuthFrame>
  );
}
