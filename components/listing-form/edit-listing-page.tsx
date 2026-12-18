"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Building2, CircleAlert, Clock, Info } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useConvexUploader } from "@/components/photo-upload";
import { VideoUpload } from "@/components/video-upload";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Callout, EmptyState, PageContainer, PageHeader } from "@/components/dashboard/ui";
import { errorMessage } from "@/lib/errors";
import { ListingForm } from "./listing-form";
import { changedFields, clearedFields, toPayload, valuesFromListing, type EditableListing, type StepId } from "./schema";
import { BackLink } from "./create-listing-page";

/** Convex document ids are lowercase base32 strings; reject anything else before querying. */
export const looksLikeId = (s: string) => /^[a-z0-9]{25,40}$/.test(s);

export function ModerationBanner({ status, rejectionReason }: { status: string; rejectionReason?: string }) {
  if (status === "rejected") {
    return (
      <Callout tone="danger" icon={CircleAlert} title="This listing wasn't approved">
        {rejectionReason ? <span className="whitespace-pre-line">Reason: {rejectionReason}</span> : "No reason was given."} Fix the issues
        and save to resubmit it for review.
      </Callout>
    );
  }
  if (status === "pending") {
    return (
      <Callout tone="warning" icon={Clock} title="In review">
        Our team is reviewing this listing. You can keep editing; it goes live once approved.
      </Callout>
    );
  }
  return (
    <Callout tone="info" icon={Info} title="Some edits need another review">
      Changes to the title, description, photos or location send the listing back for review, and it's hidden from search until approved.
      Price, terms, amenities and tags update right away.
    </Callout>
  );
}

function EditSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading listing">
      <Skeleton className="h-16 rounded-xl" />
      <Skeleton className="h-10 w-full max-w-2xl rounded-full" />
      <Skeleton className="h-[480px] rounded-xl" />
    </div>
  );
}

export function EditListingPage({ id }: { id: string }) {
  const valid = looksLikeId(id);
  const listingId = id as Id<"listings">;
  const { user } = useCurrentUser();
  const mine = useQuery(api.listings.myListings, user ? {} : "skip");
  const owned = mine?.some((l) => l._id === id);
  const canQuery = valid && user && (owned || user.role === "admin");
  const listing = useQuery(api.listings.getForEdit, canQuery ? { id: listingId } : "skip");
  const update = useMutation(api.listings.update);
  const uploader = useConvexUploader();

  // Read once on the client; the form itself only renders after data loads, so no hydration mismatch.
  const [initialStep] = useState<StepId | undefined>(() =>
    typeof window !== "undefined" && window.location.hash === "#video" ? "video" : undefined
  );

  const initial = useMemo(() => (listing ? valuesFromListing(listing as EditableListing) : null), [listing]);
  const notFound = !valid || (mine !== undefined && user && !owned && user.role !== "admin") || listing === null;

  return (
    <PageContainer className="max-w-4xl">
      <div className="space-y-2">
        <BackLink href="/dashboard/landlord/listings">Listings</BackLink>
        <PageHeader
          title={listing ? `Edit “${listing.title}”` : "Edit listing"}
          actions={
            listing ? (
              <>
                <Button asChild variant="outline" size="sm" className="press h-10">
                  <Link href={`/dashboard/landlord/listings/${id}/availability`}>Calendar</Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="press h-10">
                  <Link href={`/listings/${id}`}>View</Link>
                </Button>
              </>
            ) : undefined
          }
        />
      </div>
      {notFound ? (
        <EmptyState
          icon={Building2}
          title="Listing not found"
          description="It may have been deleted, or it belongs to another account."
          action={
            <Button asChild className="press">
              <Link href="/dashboard/landlord/listings">Back to listings</Link>
            </Button>
          }
        />
      ) : !listing || !initial ? (
        <EditSkeleton />
      ) : (
        <ListingForm
          key={listing._id}
          mode="edit"
          initialValues={initial}
          initialStep={initialStep}
          uploader={uploader}
          header={<ModerationBanner status={listing.status} rejectionReason={listing.rejectionReason} />}
          videoSlot={<VideoUpload listingId={listingId} />}
          onSubmit={async (values) => {
            const before = toPayload(initial);
            const after = toPayload(values);
            const patch = changedFields(before, after);
            const clear = clearedFields(before, after);
            if (Object.keys(patch).length === 0 && clear.length === 0) return;
            try {
              const res = await update({ id: listingId, ...patch, ...(clear.length ? { clear } : {}) });
              if (res.resubmittedForReview) toast.success("Saved and sent for review", { description: "It goes live again once approved." });
              else toast.success("Changes saved");
            } catch (e) {
              toast.error(errorMessage(e));
              throw e;
            }
          }}
        />
      )}
    </PageContainer>
  );
}
