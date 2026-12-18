import type { Metadata } from "next";
import { PublicFrame } from "@/components/public-page";
import { CheckoutStatus } from "./checkout-status";

export const metadata: Metadata = {
  title: "Checkout status",
  robots: { index: false, follow: false },
};

export default async function BillingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout_id?: string | string[] }>;
}) {
  const { checkout_id } = await searchParams;
  const checkoutId = typeof checkout_id === "string" && checkout_id.trim() ? checkout_id : undefined;
  return (
    <PublicFrame>
      <CheckoutStatus checkoutId={checkoutId} />
    </PublicFrame>
  );
}
