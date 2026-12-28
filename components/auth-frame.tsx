import type { ReactNode } from "react";
import Link from "next/link";
import { AuthSky } from "@/components/auth-sky";
import { AuthTabs } from "@/components/auth-tabs";
import { Brand } from "@/components/brand";
export function AuthFrame({
  title,
  description,
  returnTo,
  referralCode,
  children,
}: {
  title: string;
  description?: string;
  returnTo?: string;
  referralCode?: string;
  children: ReactNode;
}) {
  const params = new URLSearchParams();
  if (returnTo) params.set("redirect", returnTo);
  if (referralCode) params.set("ref", referralCode);
  return (
    <main className="public-auth getaway-auth">
      <AuthSky />
      <Link href="/" className="public-brand">
        <Brand size={40} />
      </Link>
      <section className="ds-panel public-auth-card">
        <AuthTabs query={params.size ? "?" + params.toString() : ""} />
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {children}
      </section>
      <Link href="/search" className="ds-caption">
        Continue browsing rentals
      </Link>
    </main>
  );
}
