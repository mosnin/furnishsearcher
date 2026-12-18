"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useQuery, useAction, usePaginatedQuery } from "convex/react";
import { CalendarBlank } from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import { Id, Doc } from "@/convex/_generated/dataModel";
import {
  ActionLink,
  Button,
  Empty,
  PageHeader,
  Status,
  Widget,
} from "@/components/ui-system/primitives";
import { formatDate } from "@/lib/utils";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
import styles from "./page.module.css";

type Subscription = Doc<"subscriptions"> & { paidAccessGranted: boolean };
type Payment = Doc<"payments">;

const PLAN_LABELS: Record<string, string> = {
  landlord_pro: "Landlord Pro",
  landlord_premium: "Landlord Premium",
  tenant_plus: "Tenant Plus",
};

function formatCents(cents: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

const STATUS_TONE: Record<
  string,
  "neutral" | "positive" | "caution" | "critical"
> = {
  active: "positive",
  trialing: "positive",
  completed: "positive",
  paused: "caution",
  pending: "caution",
  partially_refunded: "caution",
  failed: "critical",
  disputed: "critical",
  past_due: "critical",
  unpaid: "critical",
};

function sentence(value: string) {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function StatusBadge({ status }: { status: string }) {
  return (
    <Status tone={STATUS_TONE[status] ?? "neutral"}>{sentence(status)}</Status>
  );
}

export default function LandlordBillingPage() {
  const { authUserId } = useAuthState();
  const convexUser = useCurrentAccount() as
    | { _id: Id<"users">; email: string }
    | null
    | undefined;

  const subscription = useQuery(
    api.payments.getSubscription,
    convexUser?._id ? { userId: convexUser._id } : "skip",
  ) as Subscription | null | undefined;

  const {
    results: payments,
    status: paymentStatus,
    loadMore,
  } = usePaginatedQuery(
    api.payments.listPayments,
    convexUser?._id ? { userId: convexUser._id } : "skip",
    { initialNumItems: 20 },
  );
  const portal = useAction(api.creem.createCustomerPortal);
  const [openingPortal, setOpeningPortal] = useState(false);
  async function openPortal() {
    setOpeningPortal(true);
    try {
      window.location.assign(await portal({}));
    } catch (error) {
      toast.error(errorMessage(error, "Unable to open billing portal"));
    } finally {
      setOpeningPortal(false);
    }
  }
  const loading =
    convexUser === undefined || paymentStatus === "LoadingFirstPage";

  return (
    <div className="ds-page">
      <PageHeader
        title="Billing"
        description="Manage your subscription and view payment history."
      />
      <Widget title="Current plan">
        <div className="ds-widget-body">
          {loading ? (
            <div className={styles.skeleton}>
              <span className="ds-skeleton" />
              <span className="ds-skeleton" />
            </div>
          ) : subscription ? (
            <div className={styles.plan}>
              <div className={styles.planText}>
                <div className={styles.planName}>
                  <strong>
                    {PLAN_LABELS[subscription.plan] ?? subscription.plan}
                  </strong>
                  <StatusBadge status={subscription.status} />
                  {!subscription.paidAccessGranted && (
                    <Status tone="caution">Paid access not confirmed</Status>
                  )}
                  {subscription.billingHold && (
                    <Status tone="caution">Billing review required</Status>
                  )}
                  {subscription.mode === "test" && (
                    <Status>Test billing</Status>
                  )}
                </div>
                <p className={styles.period}>
                  <CalendarBlank size={13} aria-hidden />
                  {subscription.currentPeriodEnd > 0
                    ? `${subscription.cancelAtPeriodEnd ? "Scheduled to cancel" : "Current period ends"} on ${formatDate(subscription.currentPeriodEnd)}`
                    : "Awaiting a confirmed payment period"}
                </p>
              </div>
              <div className={styles.actions}>
                <ActionLink variant="ghost" href="/pricing">
                  View plans
                </ActionLink>
                <Button
                  variant="secondary"
                  disabled={openingPortal}
                  onClick={openPortal}
                >
                  {openingPortal ? "Opening…" : "Manage billing and invoices"}
                </Button>
              </div>
            </div>
          ) : (
            <div className={styles.plan}>
              <div className={styles.planText}>
                <div className={styles.planName}>
                  <strong>Free plan</strong>
                </div>
                <p className={styles.period}>
                  View available plans and their current features.
                </p>
              </div>
              <div className={styles.actions}>
                <ActionLink variant="primary" href="/pricing">
                  View plans
                </ActionLink>
              </div>
            </div>
          )}
        </div>
      </Widget>
      <Widget title="Payment history" description="Newest first">
        {loading ? (
          <div className={`ds-widget-body ${styles.skeleton}`}>
            {[1, 2, 3].map((i) => (
              <span key={i} className="ds-skeleton" />
            ))}
          </div>
        ) : !payments || payments.length === 0 ? (
          <Empty title="No payments yet">
            Your payment history will appear here.
          </Empty>
        ) : (
          <ul className={styles.payments}>
            {payments.map((p: Payment) => (
              <li key={p._id}>
                <div>
                  <strong>{sentence(p.purpose)}</strong>
                  <small>
                    {formatDate(p.createdAt)}
                    {!p.trustedCheckout ? " · Legacy record, unverified" : ""}
                  </small>
                </div>
                <div className={styles.amount}>
                  <StatusBadge status={p.status} />
                  <span>{formatCents(p.amountCents, p.currency)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {(paymentStatus === "CanLoadMore" ||
          paymentStatus === "LoadingMore") && (
          <footer className="ds-widget-footer">
            {paymentStatus === "CanLoadMore" ? (
              <Button variant="secondary" onClick={() => loadMore(20)}>
                Load more payments
              </Button>
            ) : (
              <span role="status">Loading more payments…</span>
            )}
          </footer>
        )}
      </Widget>
    </div>
  );
}
