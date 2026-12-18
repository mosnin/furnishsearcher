"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction, useConvexAuth, useQuery } from "convex/react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

type Plan = "landlord_pro" | "landlord_premium" | "tenant_plus";

function useCheckout() {
  const { isAuthenticated } = useConvexAuth();
  const billing = useQuery(api.payments.billingStatus);
  const [loading, setLoading] = useState(false);
  const go = async (start: () => Promise<{ checkoutUrl: string }>) => {
    setLoading(true);
    try {
      const { checkoutUrl } = await start();
      window.location.href = checkoutUrl;
    } catch (e) {
      toast.error(errorMessage(e, "Checkout couldn't start. Please try again."));
      setLoading(false);
    }
  };
  return { isAuthenticated, enabled: billing?.enabled, loading, go };
}

/** Starts a Creem subscription checkout. Disabled (with an honest label) when billing isn't configured. */
export function SubscriptionCheckoutButton({
  plan,
  label,
  className,
  variant = "default",
}: {
  plan: Plan;
  label: string;
  className?: string;
  variant?: "default" | "outline";
}) {
  const router = useRouter();
  const createCheckout = useAction(api.creem.createSubscriptionCheckout);
  const { isAuthenticated, enabled, loading, go } = useCheckout();

  if (enabled === false) {
    return (
      <Button variant="outline" disabled className={className}>
        Not available yet
      </Button>
    );
  }

  return (
    <Button
      variant={variant}
      disabled={loading || enabled === undefined}
      className={cn("press", className)}
      onClick={() => {
        if (!isAuthenticated) return router.push("/sign-in?redirect_url=/pricing");
        void go(() => createCheckout({ plan, successUrl: "/billing/success", cancelUrl: "/billing/cancel" }));
      }}
    >
      {loading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> Redirecting…
        </>
      ) : (
        label
      )}
    </Button>
  );
}

/** One-time "feature this listing" boost. Render only when billing is enabled. */
export function FeatureListingButton({ listingId, className }: { listingId: Id<"listings">; className?: string }) {
  const createCheckout = useAction(api.creem.createFeatureListingCheckout);
  const { enabled, loading, go } = useCheckout();
  if (!enabled) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={loading}
      className={cn("press gap-1.5", className)}
      onClick={() => void go(() => createCheckout({ listingId, successUrl: "/billing/success", cancelUrl: "/dashboard/landlord/listings" }))}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
      Feature
    </Button>
  );
}
