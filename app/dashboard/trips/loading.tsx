import { Skeleton } from "@/components/ui/skeleton";
import { BookingListSkeleton, TabsSkeleton } from "@/components/bookings/booking-list-skeleton";
import { PageContainer } from "@/components/bookings/page-header";

export default function TripsLoading() {
  return (
    <PageContainer>
      <div className="space-y-2">
        <Skeleton className="h-7 w-24" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <TabsSkeleton tabs={3} />
      <BookingListSkeleton />
    </PageContainer>
  );
}
