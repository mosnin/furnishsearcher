"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { Building2, CalendarDays, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AvailabilityCalendar, type CalendarBlock } from "@/components/availability-calendar";
import { DAY_MS, formatUtc } from "@/components/listing/dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BackLink } from "@/components/listing-form/create-listing-page";
import { looksLikeId } from "@/components/listing-form/edit-listing-page";
import { ListingThumb } from "@/components/bookings/media";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { EmptyState, PageContainer, PageHeader, SectionCard, cardClass } from "./ui";
import { ListingStatusBadge, type ListingStatus } from "./listing-status";

export interface StayRow {
  _id: string;
  checkIn: number;
  checkOut: number;
  status: string;
  guestName?: string;
}

/** Presentational host calendar: booked stays are read-only, host blocks can be added (with a note) and removed. */
export function AvailabilityView({
  title,
  listingId,
  otherListings = [],
  blocks,
  stays,
  onAdd,
  onRemove,
  onSwitchListing,
}: {
  title: string;
  listingId: string;
  otherListings?: { _id: string; title: string }[];
  blocks: CalendarBlock[] | undefined;
  stays: StayRow[] | undefined;
  onAdd: (start: number, end: number, note: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onSwitchListing?: (id: string) => void;
}) {
  const [pending, setPending] = useState<{ start: number; end: number } | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <PageContainer>
      <div className="space-y-2">
        <BackLink href="/dashboard/landlord/listings">Listings</BackLink>
        <PageHeader
          title="Calendar"
          description={title}
          actions={
            otherListings.length > 1 && onSwitchListing ? (
              <Select value={listingId} onValueChange={onSwitchListing}>
                <SelectTrigger className="h-11 w-full sm:w-64" aria-label="Choose listing">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {otherListings.map((l) => (
                    <SelectItem key={l._id} value={l._id}>
                      {l.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : undefined
          }
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <SectionCard title="Availability" description="Select a start and end day to block dates you can't host.">
          {blocks === undefined ? (
            <div className="grid gap-6 sm:grid-cols-2" aria-busy="true">
              <Skeleton className="h-72 rounded-xl" />
              <Skeleton className="hidden h-72 rounded-xl sm:block" />
            </div>
          ) : (
            <AvailabilityCalendar
              blocks={blocks}
              editable
              onAddBlock={(start, end) => {
                setNote("");
                setPending({ start, end });
              }}
              onRemoveBlock={(id) => void onRemove(id)}
            />
          )}
        </SectionCard>

        <SectionCard title="Booked stays" description="From confirmed reservations. Manage them from the reservation.">
          {stays === undefined ? (
            <div className="space-y-2">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : stays.length === 0 ? (
            <p className="text-sm text-muted-foreground">No upcoming stays for this listing.</p>
          ) : (
            <ul className="-mx-2 space-y-1">
              {stays.map((s) => (
                <li key={s._id}>
                  <Link
                    href={`/dashboard/bookings/${s._id}`}
                    className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{s.guestName ?? "Guest"}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatUtc(s.checkIn, "MMM d")} – {formatUtc(s.checkOut, "MMM d, yyyy")}
                        {s.status === "active" ? " · staying now" : ""}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <Dialog open={pending !== null} onOpenChange={(o) => !o && !saving && setPending(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Block these dates?</DialogTitle>
            <DialogDescription>
              {pending && `${formatUtc(pending.start)} – ${formatUtc(pending.end - DAY_MS)}`}. Guests won&apos;t be able to request them.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="block-note">Note (only you see this)</Label>
            <Input id="block-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Repainting, family visit" className="h-11" />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="press h-11" disabled={saving} onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              className="press h-11 gap-2"
              disabled={saving}
              onClick={async () => {
                if (!pending) return;
                setSaving(true);
                try {
                  await onAdd(pending.start, pending.end, note.trim());
                  setPending(null);
                } catch {
                  // toasted by caller
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Block dates
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

export function ListingAvailability({ id }: { id: string }) {
  const router = useRouter();
  const valid = looksLikeId(id);
  const listingId = id as Id<"listings">;
  const mine = useQuery(api.listings.myListings);
  const listing = mine?.find((l) => l._id === id);
  const blocks = useQuery(api.availability.getByListing, valid ? { listingId } : "skip");
  const upcoming = useQuery(api.bookings.hostReservations, { group: "upcoming" });
  const addBlock = useMutation(api.availability.addBlock);
  const removeBlock = useMutation(api.availability.removeBlock);

  if (!valid || (mine !== undefined && !listing)) {
    return (
      <PageContainer>
        <EmptyState
          icon={Building2}
          title="Listing not found"
          description="Choose one of your listings to manage its calendar."
          action={
            <Button asChild className="press">
              <Link href="/dashboard/landlord/calendar">Choose a listing</Link>
            </Button>
          }
        />
      </PageContainer>
    );
  }

  const stays: StayRow[] | undefined = upcoming
    ?.filter((b) => b.listing?._id === id)
    .map((b) => ({ _id: b._id, checkIn: b.checkIn, checkOut: b.checkOut, status: b.status, guestName: b.guest?.name }));

  return (
    <AvailabilityView
      title={listing?.title ?? "Loading…"}
      listingId={id}
      otherListings={mine?.map((l) => ({ _id: l._id, title: l.title }))}
      onSwitchListing={(next) => router.push(`/dashboard/landlord/listings/${next}/availability`)}
      blocks={blocks as CalendarBlock[] | undefined}
      stays={stays}
      onAdd={async (startDate, endDate, note) => {
        try {
          await addBlock({ listingId, startDate, endDate, note: note || undefined });
          toast.success("Dates blocked");
        } catch (e) {
          toast.error(errorMessage(e));
          throw e;
        }
      }}
      onRemove={async (blockId) => {
        try {
          await removeBlock({ id: blockId as Id<"availabilityBlocks"> });
          toast.success("Dates reopened");
        } catch (e) {
          toast.error(errorMessage(e));
        }
      }}
    />
  );
}

/** /dashboard/landlord/calendar: pick which listing's calendar to open. */
export function CalendarPicker() {
  const mine = useQuery(api.listings.myListings);
  return (
    <PageContainer>
      <PageHeader title="Calendar" description="Choose a listing to block dates and see booked stays." />
      {mine === undefined ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : mine.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No listings yet"
          description="Your calendar appears once you create a listing."
          action={
            <Button asChild className="press">
              <Link href="/dashboard/landlord/listings/new">Create a listing</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {mine.map((l) => (
            <li key={l._id}>
              <Link
                href={`/dashboard/landlord/listings/${l._id}/availability`}
                className={cn(cardClass, "lift group flex items-center gap-3 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}
              >
                <ListingThumb src={l.photos[0]} alt="" sizes="96px" zoom className="h-14 w-20 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">{l.title}</span>
                  <span className="mt-1 block">
                    <ListingStatusBadge status={l.status as ListingStatus} />
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
