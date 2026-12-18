import type { Metadata } from "next";
import Link from "next/link";
import { PublicFrame } from "@/components/public-page";

export const metadata: Metadata = {
  title: "Checkout cancelled",
  description: "Your checkout was not completed.",
  robots: { index: false, follow: false },
};

export default function BillingCancelPage() {
  return (
    <PublicFrame>
      <main className="w-status-page">
        <small>Billing</small>
        <h1>Checkout cancelled</h1>
        <p>Your checkout was not completed and you have not been charged. You can choose a plan again whenever you are ready.</p>
        <div className="w-status-actions">
          <Link className="w-black-button" href="/dashboard/landlord/billing">
            Return to billing
          </Link>
          <Link className="w-outline-button" href="/pricing">
            See plans
          </Link>
        </div>
      </main>
    </PublicFrame>
  );
}
