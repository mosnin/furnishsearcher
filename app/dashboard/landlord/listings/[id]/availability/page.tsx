"use client";

import { use } from "react";
import { useQuery, useMutation } from "convex/react";
import { ArrowLeft } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CalendarExport, CalendarFeeds } from "@/components/calendar-feeds";
import { AvailabilityCalendar } from "@/components/availability-calendar";
import {
  ActionLink,
  Empty,
  PageHeader,
  Widget,
} from "@/components/ui-system/primitives";
import { useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
import styles from "@/components/booking.module.css";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function AvailabilityPage({ params }: PageProps) {
  const { id } = use(params);
  const convexUser = useCurrentAccount();
  const listing = useQuery(
    api.listings.getById,
    id ? { id: id as Id<"listings"> } : "skip",
  );
  const blocks = useQuery(
    api.availability.getByListing,
    id ? { listingId: id as Id<"listings"> } : "skip",
  );

  const addBlock = useMutation(api.availability.addBlock);
  const removeBlock = useMutation(api.availability.removeBlock);
  const updateBlock = useMutation(api.availability.updateBlock);

  const handleAddBlock = async (
    startDate: number,
    endDate: number,
    type: "unavailable" | "booked",
    metadata?: { title: string; note: string },
  ) => {
    await addBlock({
      listingId: id as Id<"listings">,
      startDate,
      endDate,
      type,
      ...metadata,
    });
    toast.success("Dates blocked");
  };

  const handleRemoveBlock = async (blockId: string) => {
    try {
      await removeBlock({ id: blockId as Id<"availabilityBlocks"> });
      toast.success("Block removed");
    } catch (e) {
      toast.error(errorMessage(e, "Failed to remove block"));
    }
  };

  if (listing === undefined || blocks === undefined || convexUser === undefined)
    return (
      <div className="ds-page">
        <Empty title="Loading availability…" />
      </div>
    );

  if (!listing)
    return (
      <div className="ds-page">
        <Empty
          title="Listing not found"
          action={
            <ActionLink href="/dashboard/landlord/listings">
              Back to listings
            </ActionLink>
          }
        />
      </div>
    );

  const isOwner =
    convexUser?._id === listing.landlordId || convexUser?.role === "admin";

  return (
    <div className="ds-page">
      <PageHeader
        eyebrow="Listings"
        title="Availability"
        description={listing.title}
        action={
          <div className={styles.actions}>
            <ActionLink variant="ghost" href="/dashboard/landlord/listings">
              <ArrowLeft size={14} />
              Listings
            </ActionLink>
            <ActionLink href="/dashboard/landlord/calendar">
              All rentals calendar
            </ActionLink>
            <ActionLink href={`/dashboard/landlord/listings/${id}/edit`}>
              Edit listing
            </ActionLink>
          </div>
        }
      />
      <Widget
        title="Calendar"
        description="Block dates when the rental is unavailable. Travelers see blocked dates as unavailable; confirmed stays are added automatically."
      >
        <div className={styles.body}>
          <AvailabilityCalendar
            blocks={blocks ?? []}
            syncThrough={listing.calendarSyncThrough}
            onAddBlock={isOwner ? handleAddBlock : undefined}
            onRemoveBlock={isOwner ? handleRemoveBlock : undefined}
            onUpdateBlock={
              isOwner
                ? async (blockId, fields) => {
                    await updateBlock({
                      id: blockId as Id<"availabilityBlocks">,
                      ...fields,
                    });
                    toast.success("Event updated");
                  }
                : undefined
            }
            editable={isOwner}
          />
        </div>
      </Widget>
      {isOwner && <CalendarFeeds listingId={listing._id} />}
      {isOwner && <CalendarExport listingId={listing._id} />}
    </div>
  );
}
