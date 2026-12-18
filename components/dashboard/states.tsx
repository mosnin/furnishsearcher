import Link from "next/link";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cardClass } from "./ui";
import { cn } from "@/lib/utils";

/** Shown while the signed-in user's Convex row is being created by UserSync. */
export function FinishingSetup() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 py-12">
      <div className={cn(cardClass, "w-full max-w-md p-8 text-center")} role="status" aria-live="polite">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        </span>
        <h1 className="text-lg font-semibold text-foreground">Finishing setting up your account</h1>
        <p className="mt-1 text-sm text-muted-foreground">This usually takes a second or two. The page updates on its own.</p>
      </div>
    </div>
  );
}

/** Banner on every dashboard page until onboarding is complete. */
export function OnboardingBanner() {
  return (
    <div className="border-b border-border bg-secondary">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-2 text-sm text-foreground">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          Tell us whether you&apos;re traveling or hosting so we can set up the right tools.
        </p>
        <Button asChild size="sm" className="press h-9 gap-1 self-start sm:self-auto">
          <Link href="/onboarding">
            Finish setup <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </Button>
      </div>
    </div>
  );
}

/** Generic content skeleton: header + stat row + two cards. */
export function DashboardPageSkeleton({ stats = 4 }: { stats?: number }) {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      {stats > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: stats }, (_, i) => (
            <Skeleton key={i} className="h-[92px] rounded-xl" />
          ))}
        </div>
      )}
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}

/** Skeleton of the shell's sidebar while the role is unknown (no tenant-nav flash). */
export function SidebarSkeleton() {
  return (
    <div className="space-y-2 px-3 py-4" aria-hidden>
      <Skeleton className="mb-3 h-3 w-16" />
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-10 rounded-xl" />
      ))}
    </div>
  );
}
