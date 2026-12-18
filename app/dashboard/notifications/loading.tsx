import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/bookings/page-header";

export default function NotificationsLoading() {
  return (
    <PageContainer className="max-w-3xl">
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex justify-between">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="space-y-1 rounded-xl border border-border bg-card p-1 shadow-sm">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex gap-3 p-3">
            <Skeleton className="h-9 w-9 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3.5 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </PageContainer>
  );
}
