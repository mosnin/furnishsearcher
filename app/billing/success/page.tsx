import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Payment received",
  robots: { index: false, follow: false },
};

export default function BillingSuccessPage() {
  return (
    <SiteShell className="flex items-center justify-center bg-muted/40 px-4 py-16">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-7 w-7" aria-hidden />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Payment received</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Thanks. Your upgrade is applied as soon as the payment provider confirms it, usually within a few minutes.
        </p>
        <div className="mt-8 flex flex-col gap-2">
          <Button asChild className="press h-11">
            <Link href="/dashboard/landlord/billing">View billing</Link>
          </Button>
          <Button asChild variant="ghost" className="press h-11">
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    </SiteShell>
  );
}
