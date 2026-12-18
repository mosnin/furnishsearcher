import { Skeleton } from "@/components/ui/skeleton";
import { ConversationListSkeleton } from "./conversation-list";
import { ThreadSkeleton } from "./message-thread";

/** Mirrors the inbox layout: full-width list on mobile, list + thread from md up. */
export function InboxSkeleton() {
  return (
    <div className="flex h-full overflow-hidden bg-background">
      <div className="flex w-full flex-col border-r border-border bg-card md:w-80 lg:w-96">
        <div className="space-y-3 border-b border-border p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-9 w-36 rounded-lg" />
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <ConversationListSkeleton />
      </div>
      <div className="hidden min-w-0 flex-1 flex-col md:flex">
        <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        </div>
        <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
          <Skeleton className="h-10 w-14 rounded-md" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
        <div className="flex-1 px-6 py-4">
          <ThreadSkeleton />
        </div>
        <div className="border-t border-border px-4 py-3">
          <Skeleton className="mx-auto h-11 max-w-3xl rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
