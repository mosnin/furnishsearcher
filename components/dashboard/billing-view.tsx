"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { CreditCard, Receipt } from "lucide-react";
import { format } from "date-fns";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageContainer, PageHeader, SectionCard } from "./ui";

const PLAN_LABELS: Record<string, string> = {
  landlord_pro: "Host Pro",
  landlord_premium: "Host Premium",
  tenant_plus: "Traveler Plus",
};

const PURPOSE: Record<string, string> = {
  feature_listing: "Featured listing",
  subscription: "Subscription",
  security_deposit: "Security deposit",
  other: "Payment",
};

const cents = (n: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n / 100);

/** Billing is out of scope for this release: this page only reports what exists and never implies a charge. */
export function BillingView() {
  const status = useQuery(api.payments.billingStatus);
  const enabled = status?.enabled;
  const subscription = useQuery(api.payments.getActiveSubscription, enabled ? {} : "skip");
  const payments = useQuery(api.payments.getPaymentsByUser, enabled ? {} : "skip");

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Billing" description="Plans and payment history." />
      {status === undefined ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : !enabled ? (
        <EmptyState
          icon={CreditCard}
          title="Billing is not available yet"
          description="Listing and messaging guests is free while we're getting started. Nothing on your account will be charged."
        />
      ) : (
        <>
          <SectionCard title="Current plan">
            {subscription === undefined ? (
              <Skeleton className="h-12" />
            ) : subscription ? (
              <div className="flex flex-col gap-1">
                <p className="text-[15px] font-semibold text-foreground">{PLAN_LABELS[subscription.plan] ?? subscription.plan}</p>
                <p className="text-sm text-muted-foreground">
                  <span className="capitalize">{subscription.status}</span> · renews {format(subscription.currentPeriodEnd, "MMM d, yyyy")}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">You&apos;re on the free plan.</p>
                <Button asChild variant="outline" className="press h-11">
                  <Link href="/pricing">See plans</Link>
                </Button>
              </div>
            )}
          </SectionCard>
          <SectionCard title="Payment history" bodyClassName="p-0">
            {payments === undefined ? (
              <div className="space-y-2 p-4">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : payments.length === 0 ? (
              <EmptyState icon={Receipt} title="No payments yet" className="border-0" />
            ) : (
              <ul className="divide-y divide-border">
                {payments.map((p) => (
                  <li key={p._id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <div>
                      <p className="text-sm font-medium text-foreground">{PURPOSE[p.purpose] ?? "Payment"}</p>
                      <p className="text-xs text-muted-foreground">
                        {format(p._creationTime, "MMM d, yyyy")} · <span className="capitalize">{p.status}</span>
                      </p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums text-foreground">{cents(p.amountCents, p.currency)}</p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </PageContainer>
  );
}
