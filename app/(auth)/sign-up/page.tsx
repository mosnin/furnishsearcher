import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth-frame";
import { AuthForm } from "@/components/auth/auth-form";

export const metadata: Metadata = { title: "Sign up" };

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
      title="Make yourself at home."
      description="Create your account, then choose traveler or property owner."
    >
      <AuthForm
        mode="sign-up"
        returnTo={first(params.redirect)}
        referralCode={first(params.ref)}
      />
    </AuthFrame>
  );
}
