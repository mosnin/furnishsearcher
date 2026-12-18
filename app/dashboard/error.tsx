"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Dashboard error boundary. Never shows raw server messages; the digest helps support find the log. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex h-full min-h-[60vh] items-center justify-center px-4 py-12">
      <div role="alert" className="w-full max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-warning/15 text-warning">
          <TriangleAlert className="h-5 w-5" aria-hidden />
        </span>
        <h1 className="text-lg font-semibold text-foreground">This page couldn&apos;t load</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Something went wrong on our side. Try again, or head back to your dashboard.
        </p>
        {error.digest && <p className="mt-3 font-mono text-xs text-muted-foreground">Reference: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={reset} className="press">
            Try again
          </Button>
          <Button asChild variant="outline" className="press">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
