import type { Metadata } from "next";
import { NotificationList } from "@/components/notifications/notification-list";
import { PageContainer, PageHeader } from "@/components/bookings/page-header";

export const metadata: Metadata = { title: "Notifications", robots: { index: false, follow: false } };

export default function NotificationsPage() {
  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Notifications" description="Booking updates, messages and reviews in one place." />
      <NotificationList />
    </PageContainer>
  );
}
