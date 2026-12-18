import type { Metadata } from "next";
import Link from "next/link";
import { XCircle } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Payment cancelled",
  robots: { index: false, follow: false },
};

export default function BillingCancelPage() {
  return (
    <SiteShell className="flex items-center justify-center bg-muted/40 px-4 py-16">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <XCircle className="h-7 w-7" aria-hidden />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Payment cancelled</h1>
        <p className="mt-2 text-sm text-muted-foreground">The payment wasn&apos;t completed and you haven&apos;t been charged.</p>
        <div className="mt-8 flex flex-col gap-2">
          <Button asChild className="press h-11">
            <Link href="/pricing">Back to plans</Link>
          </Button>
          <Button asChild variant="ghost" className="press h-11">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      </div>
    </SiteShell>
  );
}
