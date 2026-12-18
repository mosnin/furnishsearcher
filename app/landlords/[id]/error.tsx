"use client";

import Link from "next/link";
import { RotateCcw, UserX } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";

/** A query failure (bad id, network) shows a recoverable, on-brand state inside the site chrome. */
export default function HostProfileError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <SiteShell>
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-primary">
          <UserX className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">We couldn&apos;t load this host</h1>
        <p className="mt-2 text-sm text-muted-foreground">The profile may not exist, or the connection dropped. Try again in a moment.</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button onClick={reset} className="press">
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden />
            Try again
          </Button>
          <Button asChild variant="outline" className="press">
            <Link href="/search">Search homes</Link>
          </Button>
        </div>
      </div>
    </SiteShell>
  );
}
