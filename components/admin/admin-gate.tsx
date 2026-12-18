"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cardClass } from "./page-header";
import { AdminLiveNav } from "./admin-live-nav";

export function AdminSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading admin">
      <div className="flex gap-2 overflow-hidden border-b border-border pb-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-20 shrink-0" />
        ))}
      </div>
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[126px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}

export function ForbiddenPanel({ signedOut = false }: { signedOut?: boolean }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className={`${cardClass} w-full max-w-md p-8 text-center`} role="alert">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert className="h-5 w-5" aria-hidden />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-foreground">{signedOut ? "Sign in required" : "Admins only"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {signedOut
            ? "Sign in with an admin account to open the admin console."
            : "Your account does not have access to the admin console. Error 403."}
        </p>
        <Button asChild className="press mt-6">
          <Link href={signedOut ? "/sign-in?redirect_url=/dashboard/admin" : "/dashboard"}>
            {signedOut ? "Sign in" : "Back to dashboard"}
          </Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * Client role gate for /dashboard/admin/*. Renders nothing admin-related until the
 * signed-in user is confirmed to be an admin. Cosmetic only: every admin Convex
 * function calls requireAdmin server-side (ADR-002).
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useCurrentUser();
  if (isLoading || user === undefined) return <AdminSkeleton />;
  if (user === null) return <ForbiddenPanel signedOut />;
  if (user.role !== "admin") return <ForbiddenPanel />;
  return (
    <div className="space-y-6">
      <AdminLiveNav />
      {children}
    </div>
  );
}
