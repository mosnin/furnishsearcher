"use client";

import { useEffect, useState } from "react";
import { useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { House, MagnifyingGlass } from "@phosphor-icons/react";
import { formatPrice } from "@/lib/utils";
import {
  ActionLink,
  Button,
  Empty,
  PageHeader,
  Panel,
  Status,
} from "@/components/ui-system/primitives";
import { RemoveSavedDialog } from "@/components/remove-saved-dialog";
import { toast } from "sonner";
import { useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";

const PAGE = 18;

function rooms(bedrooms: number, bathrooms: number) {
  const beds =
    bedrooms === 0
      ? "Studio"
      : `${bedrooms} ${bedrooms === 1 ? "bedroom" : "bedrooms"}`;
  return `${beds} · ${bathrooms} ${bathrooms === 1 ? "bath" : "baths"}`;
}

export default function SavedListingsPage() {
  const account = useCurrentAccount();
  const {
    results: saved,
    status,
    loadMore,
  } = usePaginatedQuery(api.saved.mine, account?._id ? {} : "skip", {
    initialNumItems: PAGE,
  });
  const unsave = useMutation(api.saved.unsave);
  const [pending, setPending] = useState<Id<"listings"> | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPending(null);
  }, [account?._id]);

  async function remove() {
    if (!pending || !account || busy) return;
    setBusy(true);
    try {
      await unsave({ tenantId: account._id, listingId: pending });
      setPending(null);
      toast.success("Removed from saved rentals");
    } catch (error) {
      toast.error(
        errorMessage(error, "Could not remove this rental. Try again."),
      );
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <PageHeader
      title="Saved rentals"
      description="Your private shortlist of monthly rentals."
      action={
        <ActionLink variant="primary" href="/search">
          <MagnifyingGlass size={14} />
          Find a rental
        </ActionLink>
      }
    />
  );

  if (account === null)
    return (
      <div className="ds-page">
        {header}
        <Panel>
          <Empty
            title="Finish setting up your account"
            action={<ActionLink href="/onboarding">Continue setup</ActionLink>}
          >
            Choose a traveler account to save rentals for later.
          </Empty>
        </Panel>
      </div>
    );

  const loading = account === undefined || status === "LoadingFirstPage";
  const more = status === "CanLoadMore" || status === "LoadingMore";
  return (
    <div className="ds-page">
      {header}
      <Panel>
        {loading ? (
          <Empty title="Loading saved rentals…" />
        ) : !saved.length ? (
          <Empty
            title="Build your shortlist"
            action={<ActionLink href="/search">Browse rentals</ActionLink>}
          >
            Save rentals from search or a listing page to compare them here.
          </Empty>
        ) : (
          <div className="ds-task-list">
            {saved.map((entry) => {
              const listing = entry.listing;
              return (
                <article className="ds-task-row items-center" key={entry._id}>
                  <div
                    className="ds-property"
                    style={{ minWidth: "min(100%, 320px)" }}
                  >
                    <span className="ds-property-thumb">
                      {listing?.photos[0] ? (
                        <img src={listing.photos[0]} alt="" />
                      ) : (
                        <House size={18} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h3>{listing ? listing.title : "Rental unavailable"}</h3>
                      {listing ? (
                        <p>
                          {[
                            `${listing.city}, ${listing.state}`,
                            rooms(listing.bedrooms, listing.bathrooms),
                            `${formatPrice(listing.price)}/mo`,
                          ].join(" · ")}
                        </p>
                      ) : (
                        <p>
                          <Status tone="caution">Not public</Status> This rental
                          is hidden right now. Keep it to check again later.
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="ds-row-actions" style={{ flex: "none" }}>
                    {listing && (
                      <ActionLink href={`/listings/${listing._id}`}>
                        View rental
                      </ActionLink>
                    )}
                    <Button
                      variant="ghost"
                      aria-label={`Remove ${listing?.title ?? "unavailable rental"} from saved rentals`}
                      onClick={() => setPending(entry.listingId)}
                    >
                      Remove
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {!loading && saved.length > 0 && (
          <footer className="ds-directory-foot">
            <span role="status">
              {`${saved.length} saved ${saved.length === 1 ? "rental" : "rentals"}${more ? " shown. More remain." : "."}`}
            </span>
            {more && (
              <Button
                variant="secondary"
                disabled={status === "LoadingMore"}
                onClick={() => loadMore(PAGE)}
              >
                {status === "LoadingMore" ? "Loading…" : "Load more"}
              </Button>
            )}
          </footer>
        )}
      </Panel>
      <RemoveSavedDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        onConfirm={() => void remove()}
        busy={busy}
      />
    </div>
  );
}
