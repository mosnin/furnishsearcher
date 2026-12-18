import { Skeleton } from "@/components/ui/skeleton";

/** Matches BookingCard: photo left (top on mobile), text and footer right. */
export function BookingListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="space-y-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm sm:flex-row">
          <Skeleton className="aspect-[16/9] w-full rounded-none sm:aspect-auto sm:h-44 sm:w-52" />
          <div className="flex-1 space-y-3 p-4 sm:p-5">
            <div className="flex justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-3.5 w-32" />
              </div>
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <Skeleton className="h-4 w-72 max-w-full" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-9 w-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function TabsSkeleton({ tabs = 3 }: { tabs?: number }) {
  return (
    <div className="flex gap-2">
      {Array.from({ length: tabs }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-24 rounded-lg" />
      ))}
    </div>
  );
}
