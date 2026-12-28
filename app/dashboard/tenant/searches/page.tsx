"use client";
import { previewOnly } from "@/lib/preview-services";
import { useState } from "react";
import { usePaginatedQuery, useMutation, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { buildSearchUrl, criteriaOnly } from "@/lib/search";
import { formatPrice, formatStayDate } from "@/lib/utils";
import { amenityLabel, propertyTypeLabel } from "@/lib/search-options";
import {
  ActionLink,
  Button,
  Empty,
  Modal,
  PageHeader,
  Panel,
  Status,
} from "@/components/ui-system/primitives";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";

const PAGE = 20;

type SavedSearch = FunctionReturnType<
  typeof api.savedSearches.mine
>["page"][number];

/** Every saved criterion as a short phrase, in the order the search form asks. */
function describe(s: SavedSearch) {
  return [
    s.propertyId,
    s.location,
    [s.city, s.state].filter(Boolean).join(", "),
    s.minPrice !== undefined ? `From ${formatPrice(s.minPrice)}/mo` : "",
    s.maxPrice !== undefined ? `Up to ${formatPrice(s.maxPrice)}/mo` : "",
    s.bedrooms !== undefined ? `${s.bedrooms}+ bedrooms` : "",
    s.bathrooms !== undefined ? `${s.bathrooms}+ bathrooms` : "",
    s.occupants ? `${s.occupants} occupants` : "",
    ...(s.propertyTypes ?? (s.propertyType ? [s.propertyType] : [])).map(
      propertyTypeLabel,
    ),
    ...(s.amenities ?? []).map(amenityLabel),
    s.petFriendly === undefined
      ? ""
      : s.petFriendly
        ? "Pet friendly"
        : "No pets",
    s.utilitiesIncluded === undefined
      ? ""
      : s.utilitiesIncluded
        ? "Utilities included"
        : "Utilities not included",
    s.parkingIncluded === undefined
      ? ""
      : s.parkingIncluded
        ? "Parking included"
        : "Parking not included",
    s.moveIn === undefined
      ? ""
      : `${formatStayDate(s.moveIn)} to ${s.moveOut === undefined ? "open end" : formatStayDate(s.moveOut)}${s.flexibleDays ? ` ±${s.flexibleDays} days` : ""}`,
  ].filter(Boolean);
}

const deliveryLabel: Record<string, string> = {
  sent: "Sent to the email provider",
  failed: "Not sent",
  unconfigured: "Not sent: email is not set up",
  pending: "Sending…",
  suppressed: "Not sent to this address",
};

export default function SavedSearchesPage() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(
    api.savedSearches.mine,
    isAuthenticated ? {} : "skip",
    { initialNumItems: PAGE },
  );
  const toggle = useMutation(api.savedSearches.toggleEmailAlerts),
    remove = useMutation(api.savedSearches.remove),
    retry = useMutation(api.searchAlerts.retry);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{
    id: Id<"savedSearches">;
    name: string;
  } | null>(null);

  async function run(
    key: string,
    action: () => Promise<unknown>,
    success: string,
  ) {
    if (busy) return false;
    setBusy(key);
    try {
      await action();
      toast.success(success);
      return true;
    } catch (err) {
      toast.error(errorMessage(err, "Could not update this search."));
      return false;
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ds-page">
      <PageHeader
        title="Saved searches"
        description={previewOnly ? "Run a saved search again with the same filters." : "Run a saved search again, or get an email when new rentals match it."}
        action={
          <ActionLink variant="primary" href="/search">
            <MagnifyingGlass size={14} />
            New search
          </ActionLink>
        }
      />
      <Panel>
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading saved searches…" />
        ) : !results.length ? (
          <Empty
            title="No saved searches"
            action={<ActionLink href="/search">Start a search</ActionLink>}
          >
            Save a search to return to its location, budget, dates and
            amenities.
          </Empty>
        ) : (
          <div className="ds-task-list">
            {results.map((s) => {
              let url: string | null = null;
              try {
                url = buildSearchUrl(criteriaOnly(s));
              } catch {
                /* Legacy invalid filters can still be removed. */
              }
              const details = describe(s);
              const delivery = s.latestDelivery;
              return (
                <article className="ds-task-row" key={s._id}>
                  <div style={{ minWidth: "min(100%, 320px)" }}>
                    <h3>{s.name}</h3>
                    <p>{details.join(" · ") || "All monthly rentals"}</p>
                    {!previewOnly && (
                      <label className="ds-check-label mt-2">
                        <Switch
                          style={{ flex: "none" }}
                          checked={s.emailAlerts ?? false}
                          disabled={busy !== null}
                          onCheckedChange={(enabled) =>
                            void run(
                              `alerts-${s._id}`,
                              () => toggle({ id: s._id, enabled }),
                              enabled ? "Email alerts on" : "Email alerts off",
                            )
                          }
                        />
                        Email me about new matches
                      </label>
                    )}
                    {delivery && (
                      <p className="ds-caption">
                        Latest alert:{" "}
                        {deliveryLabel[delivery.status] ?? delivery.status}
                      </p>
                    )}
                    {delivery &&
                      ["failed", "unconfigured"].includes(delivery.status) && (
                        <Button
                          variant="secondary"
                          disabled={busy !== null}
                          onClick={() =>
                            void run(
                              `retry-${s._id}`,
                              () => retry({ deliveryId: delivery.id }),
                              "Alert queued again",
                            )
                          }
                        >
                          Send latest alert again
                        </Button>
                      )}
                  </div>
                  <div className="ds-row-actions" style={{ flex: "none" }}>
                    {url ? (
                      <ActionLink href={url}>Run search</ActionLink>
                    ) : (
                      <Status tone="caution">Criteria no longer valid</Status>
                    )}
                    <Button
                      variant="ghost"
                      disabled={busy !== null}
                      aria-label={`Remove saved search ${s.name}`}
                      onClick={() => setRemoving({ id: s._id, name: s.name })}
                    >
                      Remove
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {status !== "LoadingFirstPage" && results.length > 0 && (
          <footer className="ds-directory-foot">
            <span role="status">
              {`${results.length} saved ${results.length === 1 ? "search" : "searches"}${status === "Exhausted" ? "." : " shown. More remain."}`}
            </span>
            {(status === "CanLoadMore" || status === "LoadingMore") && (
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
      <Modal
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(null);
        }}
        title="Remove this saved search?"
        description={
          removing
            ? `“${removing.name}” and its email alerts will stop. Your saved rentals are not affected.`
            : undefined
        }
      >
        <footer className="ds-dialog-footer">
          <Button
            variant="secondary"
            disabled={busy !== null}
            onClick={() => setRemoving(null)}
          >
            Keep search
          </Button>
          <Button
            variant="danger"
            disabled={busy !== null}
            onClick={async () => {
              if (!removing) return;
              const target = removing;
              if (
                await run(
                  `remove-${target.id}`,
                  () => remove({ id: target.id }),
                  "Saved search removed",
                )
              )
                setRemoving(null);
            }}
          >
            {busy?.startsWith("remove-") ? "Removing…" : "Remove search"}
          </Button>
        </footer>
      </Modal>
    </div>
  );
}
