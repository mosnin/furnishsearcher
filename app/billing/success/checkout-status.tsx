"use client";

import Link from "next/link";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

const TITLES: Record<string, string> = {
  completed: "Payment confirmed",
  refunded: "Payment refunded",
  partially_refunded: "Payment partially refunded",
  disputed: "Payment under review",
  failed: "Payment failed",
};

export function CheckoutStatus({ checkoutId }: { checkoutId?: string }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const payment = useQuery(
    api.payments.getCheckout,
    isAuthenticated && checkoutId ? { checkoutId } : "skip",
  );
  const title =
    (payment && TITLES[payment.status]) ?? (!isLoading && !isAuthenticated ? "Payment status" : "Checking payment status");
  const message = isLoading
    ? "Loading your account…"
    : !isAuthenticated
      ? "Sign in to see the status of this payment."
      : !checkoutId
        ? "No checkout reference was supplied. Your billing page lists confirmed payments."
        : payment === undefined
          ? "Looking up this checkout…"
          : payment === null
            ? "This checkout is not in your account. Check your billing page or contact support."
            : payment.status === "completed"
              ? "The payment provider confirmed this checkout. Access lasts for the confirmed paid period. Listings still need to meet publication requirements."
              : payment.status === "pending"
                ? "Confirmation has not arrived yet. This page updates when it does. If it stays pending, check billing or contact support before starting another checkout."
                : "Your billing page shows the recorded status, or you can contact support.";
  const signInHref = `/sign-in?redirect=${encodeURIComponent(
    checkoutId ? `/billing/success?checkout_id=${encodeURIComponent(checkoutId)}` : "/billing/success",
  )}`;

  return (
    <main className="w-status-page">
      <small>Billing</small>
      <h1>{title}</h1>
      <p role="status">{message}</p>
      <div className="w-status-actions">
        <Link className="w-black-button" href={isAuthenticated ? "/dashboard/landlord/billing" : signInHref}>
          {isAuthenticated ? "View billing" : "Sign in"}
        </Link>
        <Link className="w-outline-button" href={isAuthenticated ? "/dashboard" : "/contact"}>
          {isAuthenticated ? "Go to dashboard" : "Contact support"}
        </Link>
      </div>
    </main>
  );
}
