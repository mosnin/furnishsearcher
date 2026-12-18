import { cn } from "@/lib/utils";
import { money, nightsBetween } from "./format";
import type { BookingLite } from "./types";

/** Rent is prorated per night (rate × nights / 30), plus cleaning fee. Deposit is refundable and shown separately. */
export function PriceBreakdown({
  booking,
  className,
}: {
  booking: Pick<BookingLite, "monthlyRate" | "checkIn" | "checkOut" | "cleaningFee" | "securityDeposit" | "totalEstimate">;
  className?: string;
}) {
  const nights = nightsBetween(booking.checkIn, booking.checkOut);
  const rent = booking.totalEstimate - (booking.cleaningFee ?? 0);
  return (
    <div className={cn("space-y-2 text-sm", className)}>
      <dl className="space-y-2">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">
            {money(booking.monthlyRate)}/month × {nights} night{nights === 1 ? "" : "s"}
          </dt>
          <dd className="tabular-nums text-foreground">{money(rent)}</dd>
        </div>
        {booking.cleaningFee ? (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Cleaning fee</dt>
            <dd className="tabular-nums text-foreground">{money(booking.cleaningFee)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4 border-t border-border pt-2 font-semibold">
          <dt className="text-foreground">Estimated total</dt>
          <dd className="tabular-nums text-foreground">{money(booking.totalEstimate)}</dd>
        </div>
        {booking.securityDeposit ? (
          <div className="flex justify-between gap-4 text-xs">
            <dt className="text-muted-foreground">Refundable security deposit (not included)</dt>
            <dd className="tabular-nums text-muted-foreground">{money(booking.securityDeposit)}</dd>
          </div>
        ) : null}
      </dl>
      <p className="pt-1 text-xs text-muted-foreground">Rent is prorated by night at the monthly rate. Payment is arranged between guest and host.</p>
    </div>
  );
}
