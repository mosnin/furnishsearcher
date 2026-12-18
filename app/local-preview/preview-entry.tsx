"use client";

import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LocalPreviewEntry({ expectedEmail }: { expectedEmail: string }) {
  const { data, isPending } = authClient.useSession();
  const started = useRef(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (isPending || started.current) return;
    started.current = true;
    const email = data?.user.email;
    if (email === expectedEmail) {
      window.location.replace("/dashboard");
      return;
    }
    if (email) {
      setError(
        "A different account is already signed in. Open this local preview in a private window to use the preview account.",
      );
      return;
    }
    void (async () => {
      try {
        const response = await fetch("/api/local-preview", {
          method: "POST",
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Preview authentication unavailable");
        const payload = await response.json();
        if (payload.email !== expectedEmail)
          throw new Error("Preview account mismatch");
        window.location.replace("/dashboard");
      } catch {
        setError(
          "Could not start the local preview. Reload to retry, or restart npm run dev:preview.",
        );
      }
    })();
  }, [isPending, data?.user.email, expectedEmail]);
  return (
    <main className="mx-auto max-w-lg px-6 py-20">
      <p className="text-sm text-slate-500">Local development preview</p>
      <h1 className="mt-3 text-2xl font-semibold">Opening your dashboard</h1>
      <p className="mt-4 text-slate-600" role="status">
        {error ||
          "Signing in to the reserved preview account with a local email code. No login form is needed."}
      </p>
    </main>
  );
}
