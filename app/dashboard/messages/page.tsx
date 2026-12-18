import type { Metadata } from "next";
import { Suspense } from "react";
import { Inbox } from "@/components/messaging/inbox";
import { InboxSkeleton } from "@/components/messaging/inbox-skeleton";

export const metadata: Metadata = {
  title: "Messages",
  robots: { index: false, follow: false },
};

export default function MessagesPage() {
  return (
    <Suspense fallback={<InboxSkeleton />}>
      <Inbox />
    </Suspense>
  );
}
