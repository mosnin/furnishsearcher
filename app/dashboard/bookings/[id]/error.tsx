"use client";

import Link from "next/link";
import { CalendarX } from "lucide-react";
import { Button } from "@/components/ui/button";

/** A malformed booking id makes Convex argument validation throw; show a calm fallback. */
export default function BookingError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
        <CalendarX className="h-5 w-5" aria-hidden />
      </span>
      <h1 className="text-lg font-semibold text-foreground">We couldn&apos;t load this booking</h1>
      <p className="mt-1 text-sm text-muted-foreground">The link may be wrong or the booking may no longer exist.</p>
      <div className="mt-6 flex gap-2">
        <Button variant="outline" onClick={reset} className="press">
          Try again
        </Button>
        <Button asChild className="press">
          <Link href="/dashboard">Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
