"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { House, ArrowSquareOut, Trash } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  PageHeader,
  Panel,
  Input,
  SelectField,
  Button,
  Modal,
  Empty,
  Status,
} from "@/components/ui-system/primitives";
import { StaffListingReview } from "@/components/staff-listing-review";
import { ListingStatus } from "@/components/dashboard/home-widgets";
import { DirectoryFoot, formatDollars } from "@/components/admin/admin-ui";
import { formatDate } from "@/lib/utils";
import { errorMessage } from "@/lib/errors";

type StatusFilter = "all" | "active" | "pending" | "inactive" | "rejected";
const statusOptions = [
  { value: "all", label: "Any status" },
  { value: "pending", label: "In review" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "rejected", label: "Rejected" },
];
const blank = { status: "all" as StatusFilter, search: "" };

export default function AdminListingsPage() {
  const [draft, setDraft] = useState(blank),
    [filter, setFilter] = useState(blank);
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.listings,
    {
      ...(filter.status === "all" ? {} : { status: filter.status }),
      ...(filter.search ? { search: filter.search } : {}),
    },
    { initialNumItems: 25 },
  );
  const deleteListing = useMutation(api.listings.deleteListing);
  const [target, setTarget] = useState<{
      id: Id<"listings">;
      title: string;
    } | null>(null),
    [deleting, setDeleting] = useState(false),
    [error, setError] = useState("");
  const focus = useRef<HTMLElement | null>(null);
  const more = status === "CanLoadMore" || status === "LoadingMore";

  async function remove() {
    if (!target || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await deleteListing({ id: target.id });
      toast.success("Listing deleted");
      setTarget(null);
    } catch (e) {
      setError(errorMessage(e, "Could not delete this listing."));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="ds-page">
      <PageHeader
        title="Listings"
        description="Every listing on the platform, newest first. Review pending revisions and remove listings that break the rules."
      />
      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFilter({ ...draft, search: draft.search.trim() });
          }}
        >
          <div className="ds-admin-filters">
            <label className="ds-field ds-field--grow">
              Find a listing
              <Input
                value={draft.search}
                maxLength={120}
                placeholder="Title, city or neighborhood"
                onChange={(e) => setDraft({ ...draft, search: e.target.value })}
              />
            </label>
            <SelectField
              label="Status"
              value={draft.status}
              onValueChange={(value) =>
                setDraft({ ...draft, status: value as StatusFilter })
              }
              options={statusOptions}
            />
            <div className="ds-admin-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setDraft(blank);
                  setFilter(blank);
                }}
              >
                Clear
              </Button>
              <Button type="submit">Search</Button>
            </div>
          </div>
        </form>
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading listings…" />
        ) : !results.length ? (
          <Empty
            title={more ? "No matches on this page" : "No matching listings"}
          >
            {more
              ? "Load more to keep looking."
              : "Adjust the filters and search again."}
          </Empty>
        ) : (
          <div
            className="ds-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Listings"
          >
            <table className="ds-table ds-admin-table">
              <thead>
                <tr>
                  <th>Listing</th>
                  <th>Owner</th>
                  <th>Status</th>
                  <th>Rent</th>
                  <th>Views</th>
                  <th>Created</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((listing) => (
                  <tr key={listing._id}>
                    <td>
                      <div className="ds-property">
                        <span className="ds-property-thumb">
                          {listing.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={listing.photo} alt="" />
                          ) : (
                            <House size={18} />
                          )}
                        </span>
                        <div>
                          <strong>{listing.title}</strong>
                          <small>
                            {listing.city}, {listing.state}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      {listing.landlordName}
                      {listing.landlordSuspended && (
                        <small>
                          <Status tone="critical">Owner suspended</Status>
                        </small>
                      )}
                    </td>
                    <td>
                      <ListingStatus status={listing.status} />
                      {listing.moderationHold && <small>On hold</small>}
                    </td>
                    <td>{formatDollars(listing.price)}/mo</td>
                    <td>{listing.views.toLocaleString("en-US")}</td>
                    <td>{formatDate(listing.createdAt)}</td>
                    <td>
                      <div className="ds-row-actions">
                        <Link
                          className="ds-button ds-button--ghost ds-button--icon"
                          href={`/listings/${listing._id}`}
                          target="_blank"
                          aria-label={`Open ${listing.title} in a new tab`}
                        >
                          <ArrowSquareOut size={15} />
                        </Link>
                        <StaffListingReview id={listing._id} />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${listing.title}`}
                          onClick={(e) => {
                            focus.current = e.currentTarget;
                            setError("");
                            setTarget({
                              id: listing._id,
                              title: listing.title,
                            });
                          }}
                        >
                          <Trash size={15} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <DirectoryFoot
          status={status}
          loaded={results.length}
          noun={results.length === 1 ? "listing" : "listings"}
          onMore={() => loadMore(25)}
          more="Load more listings"
        />
      </Panel>
      <Modal
        open={!!target}
        onOpenChange={(next) => {
          if (!next && !deleting) setTarget(null);
        }}
        title="Delete listing"
        description={target?.title}
        finalFocus={focus}
      >
        <div className="ds-dialog-body">
          <p className="ds-caption">
            The listing, its location, calendar links and travelers&rsquo; saves
            are removed for good. This cannot be undone.
          </p>
          {error && (
            <p role="alert" className="ds-admin-alert">
              {error}
            </p>
          )}
        </div>
        <footer className="ds-dialog-footer">
          <Button
            variant="secondary"
            disabled={deleting}
            onClick={() => setTarget(null)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={deleting}
            onClick={() => void remove()}
          >
            {deleting ? "Deleting…" : "Delete listing"}
          </Button>
        </footer>
      </Modal>
    </div>
  );
}
