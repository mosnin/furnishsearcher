"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { ArrowRight, Bell, BellOff, Bookmark, ClipboardList, Heart, Plane, Play, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { ListingCard, type ListingCardData } from "@/components/listing-card";
import { Reveal } from "@/components/motion";
import { ListingThumb } from "@/components/bookings/media";
import { StatusBadge } from "@/components/bookings/status-badge";
import { fmtAgo, fmtRange, money, nextStep } from "@/components/bookings/format";
import { formatUtc } from "@/components/listing/dates";
import { intentChips, intentToParams, type SearchIntent } from "@/lib/intent";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { BookingRow, toBookingRow, type BookingRowData } from "./booking-row";
import { ConfirmDialog } from "./confirm-dialog";
import { EmptyState, PageContainer, PageHeader, SectionCard, cardClass } from "./ui";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SavedRow {
  _id: string;
  listingId: string;
  savedAt: number;
  available: boolean;
  listing: ListingCardData | null;
}

export interface SavedSearchRow {
  _id: string;
  name: string;
  emailAlerts?: boolean;
  createdAt: number;
  intent: SearchIntent;
}

export interface HousingRequestMine {
  _id: string;
  city: string;
  state: string;
  moveInDate: number;
  duration: number;
  maxBudget: number;
  bedrooms: number;
  status: "open" | "fulfilled" | "closed";
  createdAt: number;
}

export interface UpcomingTrip extends BookingRowData {
  hostName?: string;
  city?: string;
  state?: string;
}

export const searchHref = (intent: SearchIntent) => {
  const qs = intentToParams(intent).toString();
  return qs ? `/search?${qs}` : "/search";
};

// ---------------------------------------------------------------------------
// Saved listings
// ---------------------------------------------------------------------------

export function SavedGrid({ rows, onUnsave }: { rows: SavedRow[]; onUnsave: (listingId: string) => void }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r, i) => (
        <li key={r._id}>
          <Reveal index={i} className="h-full">
            {r.listing ? (
              <ListingCard listing={r.listing} saved onToggleSave={onUnsave} />
            ) : (
              <div className={cn(cardClass, "flex h-full flex-col justify-between gap-3 p-4")}>
                <div>
                  <p className="text-sm font-semibold text-foreground">No longer available</p>
                  <p className="mt-1 text-sm text-muted-foreground">This home isn&apos;t listed right now. Saved {fmtAgo(r.savedAt)}.</p>
                </div>
                <Button variant="outline" size="sm" className="press h-10 gap-1.5 self-start" onClick={() => onUnsave(r.listingId)}>
                  <X className="h-4 w-4" aria-hidden /> Remove
                </Button>
              </div>
            )}
          </Reveal>
        </li>
      ))}
    </ul>
  );
}

export function SavedView({ rows, onUnsave }: { rows: SavedRow[] | undefined; onUnsave: (listingId: string) => void }) {
  return (
    <PageContainer className="max-w-6xl">
      <PageHeader title="Saved homes" description="Homes you hearted while searching." />
      {rows === undefined ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="aspect-[4/3] rounded-xl" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No saved homes yet"
          description="Tap the heart on any listing to keep it here."
          action={
            <Button asChild className="press h-11">
              <Link href="/search">Start searching</Link>
            </Button>
          }
        />
      ) : (
        <SavedGrid rows={rows} onUnsave={onUnsave} />
      )}
    </PageContainer>
  );
}

export function useUnsave() {
  const unsave = useMutation(api.saved.unsave);
  return async (listingId: string) => {
    try {
      await unsave({ listingId: listingId as Id<"listings"> });
      toast.success("Removed from saved");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
}

export function GuestSaved() {
  const rows = useQuery(api.saved.getSaved);
  const onUnsave = useUnsave();
  return <SavedView rows={rows as SavedRow[] | undefined} onUnsave={onUnsave} />;
}

// ---------------------------------------------------------------------------
// Saved searches
// ---------------------------------------------------------------------------

export function SavedSearchItem({
  search: s,
  onToggleAlerts,
  onDelete,
  compact,
}: {
  search: SavedSearchRow;
  onToggleAlerts?: (id: string, on: boolean) => void;
  onDelete?: (s: SavedSearchRow) => void;
  compact?: boolean;
}) {
  const chips = intentChips(s.intent).filter((c) => c.key !== "text");
  const switchId = `alerts-${s._id}`;
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center", compact ? "py-2" : cn(cardClass, "p-4"))}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-foreground">{s.name}</p>
        {s.intent.raw && <p className="truncate text-sm text-muted-foreground">&ldquo;{s.intent.raw}&rdquo;</p>}
        {chips.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Filters">
            {chips.slice(0, compact ? 4 : 12).map((c) => (
              <li key={String(c.key)} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                {c.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onToggleAlerts && (
          <label htmlFor={switchId} className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground">
            {s.emailAlerts ? <Bell className="h-4 w-4" aria-hidden /> : <BellOff className="h-4 w-4" aria-hidden />}
            Email alerts
            <Switch
              id={switchId}
              checked={Boolean(s.emailAlerts)}
              onCheckedChange={(on) => onToggleAlerts(s._id, on)}
              className="pop"
              data-active={Boolean(s.emailAlerts)}
            />
          </label>
        )}
        <Button asChild size="sm" className="press h-10 gap-1.5">
          <Link href={searchHref(s.intent)} aria-label={`Run search: ${s.name}`}>
            <Play className="h-3.5 w-3.5" aria-hidden /> Run
          </Link>
        </Button>
        {onDelete && (
          <Button
            size="icon"
            variant="ghost"
            className="press h-10 w-10 text-muted-foreground hover:text-destructive"
            aria-label={`Delete saved search ${s.name}`}
            onClick={() => onDelete(s)}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

export function SavedSearchesView({
  rows,
  onToggleAlerts,
  onDelete,
}: {
  rows: SavedSearchRow[] | undefined;
  onToggleAlerts: (id: string, on: boolean) => void;
  onDelete: (s: SavedSearchRow) => void;
}) {
  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Saved searches" description="Re-run a search in one tap, or get an email when a new home matches." />
      {rows === undefined ? (
        <div className="space-y-3" aria-busy="true">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved searches"
          description="Run a search and choose “Save search” to keep it here."
          action={
            <Button asChild className="press h-11 gap-1.5">
              <Link href="/search">
                <Search className="h-4 w-4" aria-hidden /> Search homes
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((s, i) => (
            <li key={s._id}>
              <Reveal index={i}>
                <SavedSearchItem search={s} onToggleAlerts={onToggleAlerts} onDelete={onDelete} />
              </Reveal>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}

export function GuestSearches() {
  const rows = useQuery(api.savedSearches.getMine);
  const toggle = useMutation(api.savedSearches.toggleEmailAlerts);
  const remove = useMutation(api.savedSearches.remove);
  const [toDelete, setToDelete] = useState<SavedSearchRow | null>(null);
  return (
    <>
      <SavedSearchesView
        rows={rows as SavedSearchRow[] | undefined}
        onToggleAlerts={async (id, enabled) => {
          try {
            await toggle({ id: id as Id<"savedSearches">, enabled });
            toast.success(enabled ? "Email alerts on" : "Email alerts off");
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
        onDelete={setToDelete}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this saved search?"
        description={`“${toDelete?.name ?? ""}” and its email alerts will be removed.`}
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await remove({ id: toDelete._id as Id<"savedSearches"> });
            toast.success("Saved search deleted");
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Housing requests (guest side)
// ---------------------------------------------------------------------------

const REQUEST_STATUS = {
  open: { label: "Open", className: "bg-success/15 text-success" },
  fulfilled: { label: "Found a place", className: "bg-primary/10 text-primary" },
  closed: { label: "Closed", className: "bg-muted text-muted-foreground" },
} as const;

export function HousingRequestItem({ request: r, onClose }: { request: HousingRequestMine; onClose?: (id: string) => void }) {
  const meta = REQUEST_STATUS[r.status];
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
          {r.city}, {r.state}
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", meta.className)}>{meta.label}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Move in {formatUtc(r.moveInDate, "MMM d, yyyy")} · {r.duration} mo · up to {money(r.maxBudget)}/mo
        </p>
      </div>
      {r.status === "open" && onClose && (
        <Button variant="ghost" size="sm" className="press h-10 self-start text-muted-foreground" onClick={() => onClose(r._id)}>
          Close request
        </Button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Guest overview
// ---------------------------------------------------------------------------

export interface GuestOverviewData {
  name: string;
  nextTrip: UpcomingTrip | null | undefined;
  pending: BookingRowData[] | undefined;
  saved: SavedRow[] | undefined;
  searches: SavedSearchRow[] | undefined;
  requests: HousingRequestMine[] | undefined;
}

export function NextTripCard({ trip }: { trip: UpcomingTrip }) {
  const step = nextStep(trip.status, "guest");
  return (
    <Link
      href={`/dashboard/bookings/${trip._id}`}
      className={cn(cardClass, "lift group flex flex-col overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row")}
    >
      <ListingThumb src={trip.photo} alt="" sizes="(min-width:640px) 280px, 100vw" zoom priority className="aspect-[16/9] w-full sm:aspect-auto sm:w-64" />
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{trip.status === "active" ? "Staying now" : "Next trip"}</p>
          <StatusBadge status={trip.status} size="xs" />
        </div>
        <h2 className="mt-1 text-lg font-semibold text-foreground">{trip.listingTitle}</h2>
        <p className="text-sm text-muted-foreground">
          {[trip.city && trip.state ? `${trip.city}, ${trip.state}` : null, fmtRange(trip.checkIn, trip.checkOut)].filter(Boolean).join(" · ")}
        </p>
        {trip.hostName && <p className="mt-1 text-sm text-muted-foreground">Hosted by {trip.hostName}</p>}
        {step && <p className="mt-3 text-sm text-foreground">{step}</p>}
        <span className="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-medium text-primary">
          View trip <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

export function GuestOverviewView({ data, onCloseRequest }: { data: GuestOverviewData; onCloseRequest?: (id: string) => void }) {
  const openRequests = data.requests?.filter((r) => r.status === "open") ?? [];
  return (
    <PageContainer>
      <PageHeader
        title={`Welcome back${data.name ? `, ${data.name}` : ""}`}
        description="Your trips, saved homes and searches."
        actions={
          <Button asChild className="press h-11 gap-1.5">
            <Link href="/search">
              <Search className="h-4 w-4" aria-hidden /> Find a place
            </Link>
          </Button>
        }
      />

      {data.nextTrip === undefined ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : data.nextTrip ? (
        <Reveal>
          <NextTripCard trip={data.nextTrip} />
        </Reveal>
      ) : (
        <EmptyState
          icon={Plane}
          title="No upcoming trips"
          description="When a host confirms your stay, it shows up here."
          action={
            <Button asChild className="press h-11">
              <Link href="/search">Explore homes</Link>
            </Button>
          }
        />
      )}

      {data.pending && data.pending.length > 0 && (
        <SectionCard
          title="Pending requests"
          action={
            <Link href="/dashboard/trips" className="text-sm font-medium text-primary hover:underline">
              All trips
            </Link>
          }
          bodyClassName="p-2 sm:p-3"
        >
          <ul>
            {data.pending.slice(0, 4).map((b) => (
              <li key={b._id}>
                <BookingRow booking={b} otherLabel="Host" />
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard
        title="Saved homes"
        action={
          <Link href="/dashboard/tenant/saved" className="text-sm font-medium text-primary hover:underline">
            See all
          </Link>
        }
      >
        {data.saved === undefined ? (
          <div className="flex gap-4 overflow-hidden">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-40 w-56 shrink-0 rounded-xl" />
            ))}
          </div>
        ) : data.saved.filter((s) => s.listing).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing saved yet. Tap the heart on a listing to keep it here.
          </p>
        ) : (
          <ul className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2">
            {data.saved
              .filter((s) => s.listing)
              .slice(0, 8)
              .map((s) => (
                <li key={s._id} className="w-56 shrink-0 snap-start">
                  <Link href={`/listings/${s.listingId}`} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <ListingThumb src={s.listing!.photos[0]} alt="" sizes="224px" zoom className="aspect-[4/3] rounded-xl" />
                    <p className="mt-2 truncate text-sm font-medium text-foreground">{s.listing!.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.listing!.city}, {s.listing!.state} · {money(s.listing!.price)}/mo
                    </p>
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </SectionCard>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <SectionCard
          title="Saved searches"
          action={
            <Link href="/dashboard/tenant/searches" className="text-sm font-medium text-primary hover:underline">
              Manage
            </Link>
          }
          bodyClassName="px-4 py-2 sm:px-5"
        >
          {data.searches === undefined ? (
            <Skeleton className="my-2 h-16" />
          ) : data.searches.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">Save a search from the results page to re-run it here.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.searches.slice(0, 4).map((s) => (
                <li key={s._id}>
                  <SavedSearchItem search={s} compact />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Housing requests"
          description="Tell hosts what you need and let them reach out."
          action={
            <Link href="/housing-request" className="text-sm font-medium text-primary hover:underline">
              New request
            </Link>
          }
          bodyClassName="px-4 py-1 sm:px-5"
        >
          {data.requests === undefined ? (
            <Skeleton className="my-3 h-12" />
          ) : data.requests.length === 0 ? (
            <div className="flex items-center gap-3 py-3">
              <ClipboardList className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              <p className="text-sm text-muted-foreground">No requests yet.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {[...openRequests, ...data.requests.filter((r) => r.status !== "open")].slice(0, 4).map((r) => (
                <li key={r._id}>
                  <HousingRequestItem request={r} onClose={onCloseRequest} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </PageContainer>
  );
}

export function GuestOverview() {
  const { user } = useCurrentUser();
  const upcoming = useQuery(api.bookings.myTrips, { group: "upcoming" });
  const pending = useQuery(api.bookings.myTrips, { group: "pending" });
  const saved = useQuery(api.saved.getSaved);
  const searches = useQuery(api.savedSearches.getMine);
  const requests = useQuery(api.housingRequests.getMine);
  const closeRequest = useMutation(api.housingRequests.close);
  const [closing, setClosing] = useState<string | null>(null);

  const first = upcoming?.[0];
  const nextTrip: UpcomingTrip | null | undefined =
    upcoming === undefined
      ? undefined
      : first
        ? { ...toBookingRow(first, "guest"), hostName: first.host?.name, city: first.listing?.city, state: first.listing?.state }
        : null;

  return (
    <>
      <GuestOverviewView
        data={{
          name: user?.firstName ?? user?.displayName ?? "",
          nextTrip,
          pending: pending?.map((b) => toBookingRow(b, "guest")),
          saved: saved as SavedRow[] | undefined,
          searches: searches as SavedSearchRow[] | undefined,
          requests: requests as HousingRequestMine[] | undefined,
        }}
        onCloseRequest={setClosing}
      />
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(o) => !o && setClosing(null)}
        title="Close this housing request?"
        description="Hosts will no longer see it. You can post a new one any time."
        confirmLabel="Close request"
        onConfirm={async () => {
          if (!closing) return;
          try {
            await closeRequest({ id: closing as Id<"housingRequests"> });
            toast.success("Request closed");
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}
