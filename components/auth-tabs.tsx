"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { previewOnly } from "@/lib/preview-services";

export function AuthTabs({ query }: { query: string }) {
  const path = usePathname();
  if (!previewOnly || (path !== "/sign-in" && path !== "/sign-up")) return null;
  const signup = path === "/sign-up";
  return (
    <nav className="getaway-auth-tabs" aria-label="Account access" data-signup={signup}>
      <Link href={"/sign-in" + query} aria-current={!signup ? "page" : undefined}>Log in</Link>
      <Link href={"/sign-up" + query} aria-current={signup ? "page" : undefined}>Sign up</Link>
    </nav>
  );
}
