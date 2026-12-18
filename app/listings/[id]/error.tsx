"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteShell } from "@/components/site-shell";

export default function ListingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <SiteShell>
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-foreground">
          We couldn&apos;t load this listing
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Check your connection and try again.
        </p>
        <div className="mt-6 flex gap-2">
          <Button onClick={reset} className="press">
            Try again
          </Button>
          <Button variant="outline" asChild>
            <Link href="/search">Browse homes</Link>
          </Button>
        </div>
      </div>
    </SiteShell>
  );
}
