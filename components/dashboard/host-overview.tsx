"use client";

import Link from "next/link";
import { usePaginatedQuery, useQuery } from "convex/react";
import { ArrowRight, Bookmark, Building2, CalendarRange, ClipboardList, Eye, MessageSquare, Plus, type LucideIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/motion";
import { cn } from "@/lib/utils";
import { BookingRow, toBookingRow, type BookingRowData } from "./booking-row";
import { canPublish, type HostListing } from "./host-listings";
import { ListingStatusBadge } from "./listing-status";
import { EmptyState, PageContainer, PageHeader, SectionCard, StatCard, cardClass } from "./ui";

export interface HostOverviewData {
  name: string;
  pendingReservations: number | undefined;
  openRequests: { count: number; more: boolean } | undefined;
  unreadMessages: number | undefined;
  listings: HostListing[] | undefined;
  upcoming: BookingRowData[] | undefined;
  pending: BookingRowData[] | undefined;
  stats: { views: number; inquiriesInRange: number; saves: number; activeListings: number } | null | undefined;
}

function ActionTile({
  icon: Icon,
  label,
  count,
  href,
  cta,
  index,
  urgent,
}: {
  icon: LucideIcon;
  label: string;
  count: string | undefined;
  href: string;
  cta: string;
  index: number;
  urgent?: boolean;
}) {
  return (
    <Reveal index={index} className="h-full">
      <Link
        href={href}
        className={cn(
          cardClass,
          "lift group flex h-full flex-col p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          urgent && "border-primary/30"
        )}
      >
        <span className="flex items-center justify-between">
          <span className={cn("flex h-9 w-9 items-center justify-center rounded-full", urgent ? "bg-primary text-primary-foreground" : "bg-secondary text-primary")}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          {count === undefined ? <Skeleton className="h-7 w-8" /> : <span className="text-2xl font-semibold tabular-nums text-foreground">{count}</span>}
        </span>
        <span className="mt-3 text-sm font-medium text-foreground">{label}</span>
        <span className="mt-auto flex items-center gap-1 pt-2 text-xs font-medium text-primary">
          {cta} <ArrowRight className="h-3 w-3 transition-transform duration-fast group-hover:translate-x-0.5" aria-hidden />
        </span>
      </Link>
    </Reveal>
  );
}

function attentionReason(l: HostListing): string | null {
  if (l.status === "rejected") return l.rejectionReason ? `Not approved: ${l.rejectionReason}` : "Not approved. Edit and resubmit.";
  if (canPublish(l)) return "Approved but unpublished. Publish it to appear in search.";
  if (l.status === "pending") return "Waiting for review.";
  return null;
}

export function HostOverviewView({ data }: { data: HostOverviewData }) {
  const attention = (data.listings ?? []).filter((l) => attentionReason(l));
  const noListings = data.listings !== undefined && data.listings.length === 0;

  return (
    <PageContainer>
      <PageHeader
        title={`Welcome back${data.name ? `, ${data.name}` : ""}`}
        description="What needs your attention today."
        actions={
          <Button asChild className="press h-11 gap-1.5">
            <Link href="/dashboard/landlord/listings/new">
              <Plus className="h-4 w-4" aria-hidden /> New listing
            </Link>
          </Button>
        }
      />

      {noListings ? (
        <EmptyState
          icon={Building2}
          title="List your first place"
          description="Add photos, set your monthly rent and terms. It goes live after a quick review."
          action={
            <Button asChild className="press h-11">
              <Link href="/dashboard/landlord/listings/new">Create a listing</Link>
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label="Action center" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ActionTile
              index={0}
              icon={CalendarRange}
              label="Reservation requests"
              count={data.pendingReservations?.toString()}
              href="/dashboard/reservations"
              cta="Review"
              urgent={(data.pendingReservations ?? 0) > 0}
            />
            <ActionTile
              index={1}
              icon={MessageSquare}
              label="Unread messages"
              count={data.unreadMessages === undefined ? undefined : data.unreadMessages >= 100 ? "99+" : String(data.unreadMessages)}
              href="/dashboard/messages"
              cta="Open inbox"
              urgent={(data.unreadMessages ?? 0) > 0}
            />
            <ActionTile
              index={2}
              icon={ClipboardList}
              label="Open housing requests"
              count={data.openRequests ? `${data.openRequests.count}${data.openRequests.more ? "+" : ""}` : undefined}
              href="/dashboard/landlord/requests"
              cta="Browse"
            />
            <ActionTile
              index={3}
              icon={Building2}
              label="Listings needing attention"
              count={data.listings === undefined ? undefined : String(attention.length)}
              href="/dashboard/landlord/listings"
              cta="Manage"
              urgent={attention.some((l) => l.status === "rejected")}
            />
          </section>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-6">
              <SectionCard
                title="Upcoming check-ins"
                action={
                  <Link href="/dashboard/reservations" className="text-sm font-medium text-primary hover:underline">
                    All reservations
                  </Link>
                }
                bodyClassName="p-2 sm:p-3"
              >
                <BookingList rows={data.upcoming} empty="No confirmed stays coming up." side="Guest" />
              </SectionCard>
              <SectionCard title="Waiting on you" description="Requests and offers in progress" bodyClassName="p-2 sm:p-3">
                <BookingList rows={data.pending} empty="Nothing pending. New requests show up here." side="Guest" />
              </SectionCard>
            </div>

            <div className="space-y-6">
              <SectionCard title="Last 30 days">
                {data.stats === undefined ? (
                  <div className="grid grid-cols-2 gap-3">
                    {Array.from({ length: 4 }, (_, i) => (
                      <Skeleton key={i} className="h-16 rounded-lg" />
                    ))}
                  </div>
                ) : data.stats === null ? (
                  <p className="text-sm text-muted-foreground">Stats will appear once guests view your listings.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <StatCard label="Views" value={data.stats.views.toLocaleString()} icon={Eye} className="border-0 bg-muted/50 p-3 shadow-none" />
                    <StatCard label="Inquiries" value={data.stats.inquiriesInRange} icon={MessageSquare} className="border-0 bg-muted/50 p-3 shadow-none" />
                    <StatCard label="Saves" value={data.stats.saves} hint="All time" icon={Bookmark} className="border-0 bg-muted/50 p-3 shadow-none" />
                    <StatCard label="Live listings" value={data.stats.activeListings} icon={Building2} className="border-0 bg-muted/50 p-3 shadow-none" />
                  </div>
                )}
                <Link href="/dashboard/landlord/analytics" className="mt-3 inline-flex min-h-[40px] items-center gap-1 text-sm font-medium text-primary hover:underline">
                  View analytics <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </SectionCard>

              {attention.length > 0 && (
                <SectionCard title="Listings needing attention" bodyClassName="p-2 sm:p-3">
                  <ul className="space-y-1">
                    {attention.slice(0, 5).map((l) => (
                      <li key={l._id}>
                        <Link
                          href={`/dashboard/landlord/listings/${l._id}/edit`}
                          className="block rounded-lg px-2 py-2 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium text-foreground">{l.title}</span>
                            <ListingStatusBadge status={l.status} />
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{attentionReason(l)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              )}
            </div>
          </div>
        </>
      )}
    </PageContainer>
  );
}

function BookingList({ rows, empty, side }: { rows: BookingRowData[] | undefined; empty: string; side: "Guest" | "Host" }) {
  if (rows === undefined) {
    return (
      <div className="space-y-2 p-2">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }
  if (rows.length === 0) return <p className="px-2 py-3 text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul>
      {rows.slice(0, 5).map((b) => (
        <li key={b._id}>
          <BookingRow booking={b} otherLabel={side} />
        </li>
      ))}
    </ul>
  );
}

export function HostOverview() {
  const { user } = useCurrentUser();
  const pendingReservations = useQuery(api.bookings.hostPendingCount);
  const unreadMessages = useQuery(api.messages.unreadCount);
  const listings = useQuery(api.listings.myListings);
  const upcoming = useQuery(api.bookings.hostReservations, { group: "upcoming" });
  const pending = useQuery(api.bookings.hostReservations, { group: "pending" });
  const stats = useQuery(api.analytics.getListingStats, { days: 30 });
  const requests = usePaginatedQuery(api.housingRequests.getOpen, {}, { initialNumItems: 10 });

  return (
    <HostOverviewView
      data={{
        name: user?.firstName ?? user?.displayName ?? "",
        pendingReservations,
        unreadMessages,
        listings: listings as HostListing[] | undefined,
        upcoming: upcoming?.map((b) => toBookingRow(b, "host")),
        pending: pending?.map((b) => toBookingRow(b, "host")),
        stats,
        openRequests:
          requests.status === "LoadingFirstPage" ? undefined : { count: requests.results.length, more: requests.status !== "Exhausted" },
      }}
    />
  );
}
