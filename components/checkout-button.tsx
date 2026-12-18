"use client";

import { useState, useRef } from "react";
import { useAction, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";

type Plan = "landlord_pro" | "landlord_premium" | "tenant_plus";

type Props = {
  plan: Plan;
  label: string;
  className?: string;
};

export function SubscriptionCheckoutButton({
  plan,
  label,
  className,
}: Props) {
  const { authUserId, isSignedIn } = useAuthState();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const requestId = useRef<string | null>(null);

  const convexUser = useCurrentAccount() as { _id: Id<"users">; email: string } | null | undefined;

  const createCheckout = useAction(api.creem.createSubscriptionCheckout);

  const handleClick = async () => {
    if (!isSignedIn) {
      router.push("/sign-in?redirect=%2Fpricing");
      return;
    }
    if (!convexUser?._id) {
      toast.error("Finish setting up your account first.");
      router.push("/onboarding");
      return;
    }
    setLoading(true);
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const result = await createCheckout({
        clientRequestId:
          requestId.current ?? (requestId.current = crypto.randomUUID()),
        userId: convexUser._id,
        plan,
        customerEmail: convexUser.email,
        successUrl: `${origin}/billing/success?checkout_id={CHECKOUT_ID}`,
        cancelUrl: `${origin}/pricing?canceled=1`,
      });
      if (typeof window !== "undefined") {
        window.location.href = result.checkoutUrl;
      }
    } catch (err) {
      const message = errorMessage(err, "Checkout failed");
      toast.error(message);
      setLoading(false);
    }
  };

  // A public pill (pricing page); the label changes in place while checkout opens.
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading}
      aria-busy={loading || undefined}
      className={cn("w-black-button", className)}
    >
      {loading ? "Opening checkout…" : label}
    </button>
  );
}

type FeatureListingProps = {
  listingId: Id<"listings">;
  className?: string;
};

export function FeatureListingButton({
  listingId,
  className,
}: FeatureListingProps) {
  const { authUserId, isSignedIn } = useAuthState();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const requestId = useRef<string | null>(null);

  const convexUser = useCurrentAccount() as { _id: Id<"users">; email: string } | null | undefined;

  const createCheckout = useAction(api.creem.createFeatureListingCheckout);

  const handleClick = async () => {
    if (!isSignedIn) {
      router.push("/sign-in");
      return;
    }
    if (!convexUser?._id) {
      toast.error("Finish setting up your account first.");
      return;
    }
    setLoading(true);
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const result = await createCheckout({
        clientRequestId:
          requestId.current ?? (requestId.current = crypto.randomUUID()),
        userId: convexUser._id,
        listingId,
        customerEmail: convexUser.email,
        successUrl: `${origin}/billing/success?checkout_id={CHECKOUT_ID}`,
        cancelUrl: `${origin}/dashboard/landlord/listings?canceled=1`,
      });
      if (typeof window !== "undefined") {
        window.location.href = result.checkoutUrl;
      }
    } catch (err) {
      const message = errorMessage(err, "Checkout failed");
      toast.error(message);
      setLoading(false);
    }
  };

  return (
    <Button
      variant="secondary"
      onClick={handleClick}
      disabled={loading}
      aria-busy={loading || undefined}
      className={className}
    >
      {loading ? "Opening checkout…" : "Feature this listing"}
    </Button>
  );
}
