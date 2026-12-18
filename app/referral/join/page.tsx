"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

/**
 * Invite link target: /referral/join?ref=CODE. Remembers the code (UserSync in
 * app/providers.tsx sends it with the first users.store call) and continues to sign-up.
 */
function Join() {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const ref = (params.get("ref") ?? "").trim().toUpperCase();
    if (/^[A-Z0-9]{4,16}$/.test(ref)) {
      try {
        window.localStorage.setItem("ref_code", ref);
      } catch {
        // storage blocked: sign-up still works, just without attribution
      }
    }
    router.replace("/sign-up");
  }, [params, router]);
  return (
    <p role="status" className="p-8 text-center text-sm text-muted-foreground">
      Taking you to sign up…
    </p>
  );
}

export default function ReferralJoinPage() {
  return (
    <Suspense>
      <Join />
    </Suspense>
  );
}
