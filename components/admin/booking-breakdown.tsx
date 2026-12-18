import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { cardClass } from "./page-header";
import { BOOKING_LABEL, BOOKING_STATUSES, type BookingStatus } from "./status-badge";
import { formatCount } from "./format";

/** Bookings by status as labelled horizontal bars (one hue, zero-based). Each row links to the filtered list. */
export function BookingBreakdown({
  counts,
  loading,
  className,
}: {
  counts?: Partial<Record<BookingStatus, { count: number; capped: boolean }>>;
  loading?: boolean;
  className?: string;
}) {
  const max = Math.max(1, ...BOOKING_STATUSES.map((s) => counts?.[s]?.count ?? 0));
  return (
    <section className={cn(cardClass, "p-4 sm:p-5", className)} aria-labelledby="bookings-breakdown-title">
      <h2 id="bookings-breakdown-title" className="text-base font-semibold text-foreground">
        Bookings by status
      </h2>
      <ul className="mt-3 space-y-0.5">
        {BOOKING_STATUSES.map((s) => {
          const c = counts?.[s];
          return (
            <li key={s}>
              <Link
                href={`/dashboard/admin/bookings?status=${s}`}
                className="grid min-h-9 grid-cols-[7rem_1fr_3rem] items-center gap-3 rounded-lg px-2 text-sm transition-colors duration-fast hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11"
              >
                <span className="text-muted-foreground">{BOOKING_LABEL[s]}</span>
                {loading ? (
                  <Skeleton className="h-2 w-full" />
                ) : (
                  <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${((c?.count ?? 0) / max) * 100}%` }}
                    />
                  </span>
                )}
                <span className="text-right font-medium tabular-nums text-foreground">{loading ? "" : formatCount(c ?? 0)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
