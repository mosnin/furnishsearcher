"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Building2, CalendarDays, CircleAlert, Eye, EyeOff, MoreHorizontal, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FeatureListingButton } from "@/components/checkout-button";
import { Reveal } from "@/components/motion";
import { ListingThumb } from "@/components/bookings/media";
import { money } from "@/components/bookings/format";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { ListingStatusBadge, type ListingStatus } from "./listing-status";
import { EmptyState, PageContainer, PageHeader, cardClass } from "./ui";

export interface HostListing {
  _id: string;
  title: string;
  city: string;
  state: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  photos: string[];
  status: ListingStatus;
  approvedAt?: number;
  rejectionReason?: string;
  featuredUntil?: number;
  createdAt: number;
}

export const canPublish = (l: Pick<HostListing, "status" | "approvedAt">) => l.status === "inactive" && Boolean(l.approvedAt);

export interface ListingActions {
  onPublish: (id: string) => void;
  onUnpublish: (id: string) => void;
  onDelete: (l: HostListing) => void;
  busyId?: string | null;
  /** Renders the paid "Feature" button for live listings when billing is configured. */
  featureSlot?: (l: HostListing) => React.ReactNode;
}

export function HostListingRow({ listing: l, actions }: { listing: HostListing; actions: ListingActions }) {
  const busy = actions.busyId === l._id;
  const [now] = useState(() => Date.now());
  const featured = l.featuredUntil && l.featuredUntil > now;
  return (
    <article className={cn(cardClass, "lift group flex flex-col gap-4 p-3 sm:flex-row sm:items-center sm:p-4")}>
      <Link href={`/dashboard/landlord/listings/${l._id}/edit`} className="block shrink-0 overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ListingThumb src={l.photos[0]} alt="" sizes="(min-width:640px) 160px, 100vw" zoom className="aspect-[16/10] w-full sm:h-24 sm:w-36" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <ListingStatusBadge status={l.status} />
          {featured && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-semibold text-foreground">Featured</span>}
        </div>
        <h3 className="mt-1 truncate text-[15px] font-semibold text-foreground">
          <Link href={`/dashboard/landlord/listings/${l._id}/edit`} className="hover:underline focus-visible:underline focus-visible:outline-none">
            {l.title}
          </Link>
        </h3>
        <p className="text-sm text-muted-foreground">
          {l.city}, {l.state} · {money(l.price)}/mo · {l.bedrooms === 0 ? "Studio" : `${l.bedrooms} bd`} · {l.bathrooms} ba
        </p>
        {l.status === "rejected" && (
          <p className="mt-2 flex items-start gap-1.5 text-sm text-destructive">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="line-clamp-2">{l.rejectionReason ? `Reason: ${l.rejectionReason}` : "Not approved."} Edit and save to resubmit.</span>
          </p>
        )}
        {l.status === "pending" && <p className="mt-1 text-xs text-muted-foreground">Our team reviews new and edited listings before they go live.</p>}
        {l.status === "inactive" && !l.approvedAt && <p className="mt-1 text-xs text-muted-foreground">Needs approval before it can be published.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
        {l.status === "active" && actions.featureSlot?.(l)}
        {canPublish(l) && (
          <Button size="sm" className="press h-10 gap-1.5" disabled={busy} onClick={() => actions.onPublish(l._id)}>
            <Upload className="h-4 w-4" aria-hidden /> Publish
          </Button>
        )}
        {l.status === "rejected" ? (
          <Button asChild size="sm" className="press h-10 gap-1.5">
            <Link href={`/dashboard/landlord/listings/${l._id}/edit`}>
              <Pencil className="h-4 w-4" aria-hidden /> Edit &amp; resubmit
            </Link>
          </Button>
        ) : (
          <Button asChild size="sm" variant="outline" className="press h-10 gap-1.5">
            <Link href={`/dashboard/landlord/listings/${l._id}/edit`}>
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </Link>
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="press h-10 w-10" aria-label={`More actions for ${l.title}`}>
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem asChild>
              <Link href={`/listings/${l._id}`}>
                <Eye className="mr-2 h-4 w-4" aria-hidden /> View listing
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={`/dashboard/landlord/listings/${l._id}/availability`}>
                <CalendarDays className="mr-2 h-4 w-4" aria-hidden /> Calendar
              </Link>
            </DropdownMenuItem>
            {l.status === "active" && (
              <DropdownMenuItem disabled={busy} onSelect={() => actions.onUnpublish(l._id)}>
                <EyeOff className="mr-2 h-4 w-4" aria-hidden /> Unpublish
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => actions.onDelete(l)}>
              <Trash2 className="mr-2 h-4 w-4" aria-hidden /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}

type Filter = "all" | ListingStatus;
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Live" },
  { id: "pending", label: "In review" },
  { id: "rejected", label: "Not approved" },
  { id: "inactive", label: "Unpublished" },
];

export function HostListingsView({ listings, actions }: { listings: HostListing[] | undefined; actions: ListingActions }) {
  const [filter, setFilter] = useState<Filter>("all");
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, active: 0, pending: 0, rejected: 0, inactive: 0 };
    for (const l of listings ?? []) {
      c.all++;
      c[l.status]++;
    }
    return c;
  }, [listings]);
  const shown = (listings ?? []).filter((l) => filter === "all" || l.status === filter);

  return (
    <PageContainer>
      <PageHeader
        title="Listings"
        description="Edit, publish and manage the homes you host."
        actions={
          <Button asChild className="press h-11 gap-1.5">
            <Link href="/dashboard/landlord/listings/new">
              <Plus className="h-4 w-4" aria-hidden /> New listing
            </Link>
          </Button>
        }
      />
      {listings === undefined ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading listings">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={cn(cardClass, "flex flex-col gap-4 p-4 sm:flex-row sm:items-center")}>
              <Skeleton className="aspect-[16/10] w-full rounded-lg sm:h-24 sm:w-36" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
              <Skeleton className="h-10 w-28" />
            </div>
          ))}
        </div>
      ) : listings.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No listings yet"
          description="Create your first listing. It takes about ten minutes and goes live after a quick review."
          action={
            <Button asChild className="press h-11 gap-1.5">
              <Link href="/dashboard/landlord/listings/new">
                <Plus className="h-4 w-4" aria-hidden /> Create a listing
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <div role="group" aria-label="Filter by status" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            {FILTERS.filter((f) => f.id === "all" || counts[f.id] > 0).map((f) => (
              <button
                key={f.id}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  filter === f.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {f.label}
                <span className="tabular-nums opacity-80">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <ul className="space-y-3">
            {shown.map((l, i) => (
              <li key={l._id}>
                <Reveal index={i}>
                  <HostListingRow listing={l} actions={actions} />
                </Reveal>
              </li>
            ))}
          </ul>
        </>
      )}
    </PageContainer>
  );
}

export function HostListings() {
  const listings = useQuery(api.listings.myListings);
  const billing = useQuery(api.payments.billingStatus);
  const publish = useMutation(api.listings.publish);
  const unpublish = useMutation(api.listings.unpublish);
  const remove = useMutation(api.listings.deleteListing);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<HostListing | null>(null);

  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusyId(id);
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <HostListingsView
        listings={listings as HostListing[] | undefined}
        actions={{
          busyId,
          onPublish: (id) => run(id, () => publish({ id: id as Id<"listings"> }), "Listing is live"),
          onUnpublish: (id) => run(id, () => unpublish({ id: id as Id<"listings"> }), "Listing unpublished"),
          onDelete: setToDelete,
          featureSlot: billing?.enabled ? (l) => <FeatureListingButton listingId={l._id as Id<"listings">} className="h-10" /> : undefined,
        }}
      />
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this listing?"
        description={
          <>
            &ldquo;{toDelete?.title}&rdquo; and its calendar will be removed permanently. Listings with open or upcoming reservations can&apos;t be deleted.
          </>
        }
        confirmLabel="Delete listing"
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await remove({ id: toDelete._id as Id<"listings"> });
            toast.success("Listing deleted");
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}
