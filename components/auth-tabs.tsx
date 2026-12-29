"use client";

import { SignIn, UserPlus } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { previewOnly } from "@/lib/preview-services";

const modes = [
  { href: "/sign-in", label: "Log in", icon: SignIn },
  { href: "/sign-up", label: "Sign up", icon: UserPlus },
];

export function AuthTabs({ query }: { query: string }) {
  const path = usePathname();
  if (!previewOnly || !modes.some(({ href }) => href === path)) return null;
  return (
    <nav className="getaway-auth-tabs" aria-label="Account access" data-signup={path === "/sign-up"}>
      {modes.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href + query} title={label} aria-label={label}
          aria-current={path === href ? "page" : undefined}>
          <Icon size={22} weight={path === href ? "fill" : "regular"} aria-hidden />
        </Link>
      ))}
    </nav>
  );
}

export function AuthSwitch({
  signup,
  disabled,
  onChange,
}: {
  signup: boolean;
  disabled: boolean;
  onChange: (signup: boolean) => void;
}) {
  return (
    <div className="getaway-auth-tabs" role="group" aria-label="Account access" data-signup={signup}>
      {modes.map(({ href, label, icon: Icon }) => {
        const isSignup = href === "/sign-up";
        const current = isSignup === signup;
        return (
          <button key={href} title={label} type="button" disabled={disabled}
            aria-label={label} aria-pressed={current} onClick={() => onChange(isSignup)}>
            <Icon size={22} weight={current ? "fill" : "regular"} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
