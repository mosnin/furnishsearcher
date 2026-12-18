import { Skeleton } from "@/components/ui/skeleton";
import { BookingListSkeleton, TabsSkeleton } from "@/components/bookings/booking-list-skeleton";
import { PageContainer } from "@/components/bookings/page-header";

export default function ReservationsLoading() {
  return (
    <PageContainer>
      <div className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <TabsSkeleton tabs={5} />
      <BookingListSkeleton />
    </PageContainer>
  );
}
