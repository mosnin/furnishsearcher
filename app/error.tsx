"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";

/**
 * Route-level error boundary. Never shows the raw error message (it can leak
 * internals); shows the digest so support can find the server log.
 */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <SiteShell>
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center sm:py-32" role="alert">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-warning/15 text-foreground">
          <TriangleAlert className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-foreground">Something went wrong</h1>
        <p className="mt-3 text-muted-foreground">This page hit an unexpected error. Try again, or head back to the homepage.</p>
        {error.digest ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Reference: <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{error.digest}</code>
          </p>
        ) : null}
        <div className="mt-8 flex flex-col gap-2 sm:flex-row">
          <Button onClick={reset} className="press">
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
            Try again
          </Button>
          <Button asChild variant="outline" className="press">
            <Link href="/">Go to the homepage</Link>
          </Button>
        </div>
      </div>
    </SiteShell>
  );
}
