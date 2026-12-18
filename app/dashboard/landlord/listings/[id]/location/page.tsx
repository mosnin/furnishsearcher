"use client";
import { use, useState } from "react";
import {
  useConvexAuth,
  useQuery,
  useAction,
  useMutation,
  usePaginatedQuery,
} from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ArrowLeft, MapPin } from "@phosphor-icons/react";
import {
  ActionLink,
  Button,
  CheckField,
  Input,
  PageHeader,
  Panel,
} from "@/components/ui-system/primitives";
import { Field } from "@/components/listing-form";
import styles from "./page.module.css";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import LeafletMap from "@/components/leaflet-map";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
export default function ListingLocation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params),
    listingId = id as Id<"listings">,
    { isAuthenticated } = useConvexAuth(),
    { authUserId: userId } = useAuthState();
  const me = useCurrentAccount(),
    listing = useQuery(api.listings.getById, me ? { id: listingId } : "skip"),
    state = useQuery(api.geo.mine, listing ? { listingId } : "skip");
  const capabilities = useQuery(api.geo.capabilities, {});
  const lookup = useAction(api.geo.lookupListing),
    confirm = useMutation(api.geo.confirm),
    correct = useMutation(api.geo.correctAddress);
  const [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [address, setAddress] = useState(""),
    [note, setNote] = useState("");
  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e, "Could not update location."));
    } finally {
      setBusy(false);
    }
  }
  if (listing === undefined)
    return (
      <div className="ds-page">
        <p role="status" className="ds-caption">
          Loading property location…
        </p>
      </div>
    );
  if (!listing)
    return (
      <div className="ds-page">
        <p className="ds-caption">This property is unavailable.</p>
      </div>
    );
  if (listing.parentListingId)
    return (
      <div className={`ds-page ${styles.page}`}>
        <PageHeader
          title="Shared property location"
          description="This unit uses its property’s confirmed address and approximate map area."
        />
        <div>
          <ActionLink
            href={`/dashboard/landlord/listings/${listing.parentListingId}/location`}
          >
            <MapPin size={14} />
            Manage shared property location
          </ActionLink>
        </div>
      </div>
    );
  return (
    <div className={`ds-page ${styles.page}`}>
      <ActionLink
        variant="ghost"
        className={styles.back}
        href="/dashboard/landlord/listings"
      >
        <ArrowLeft size={13} />
        Back to listings
      </ActionLink>
      <PageHeader
        title="Confirm property location"
        description={listing.title}
      />
      <Panel className={styles.card}>
        <h2>Private property address</h2>
        <p className={styles.address}>
          {listing.address}, {listing.city}, {listing.state} {listing.zip}
        </p>
        <p className={styles.note}>
          The public map shows an approximate area about one kilometer across.
          The exact address and source coordinates remain private. A confirmed
          match changes the content revision and requires staff approval again.
        </p>
      </Panel>
      {state?.status === "confirmed" ? (
        <Panel className={styles.card}>
          <p className={styles.confirmed}>
            Address match confirmed: {state.matchedAddress}
          </p>
          <p className={styles.note}>
            Contact support for a minor address correction. Use a new listing
            for a different property.
          </p>
          {listing.mapLatitude !== undefined &&
            listing.mapLongitude !== undefined && (
              <div className={styles.map}>
                <LeafletMap
                  fitKey={id}
                  selectedId={id}
                  listings={[
                    {
                      id,
                      title: listing.title,
                      lat: listing.mapLatitude,
                      lng: listing.mapLongitude,
                      price: listing.price,
                      city: listing.city,
                      state: listing.state,
                      bedrooms: listing.bedrooms,
                      bathrooms: listing.bathrooms,
                      photos: listing.photos,
                    },
                  ]}
                />
              </div>
            )}
        </Panel>
      ) : (
        <Panel className={styles.card}>
          <h2>Find an address match</h2>
          <CheckField checked={consent} onCheckedChange={setConsent}>
            <span>
              Send this address to{" "}
              {capabilities?.provider === "geoapify"
                ? "Geoapify"
                : "the US Census Bureau's geocoder"}{" "}
              to find an address match. I will confirm that the result matches
              my property.
            </span>
          </CheckField>
          <div>
            <Button
              disabled={busy || !capabilities || !consent}
              onClick={() =>
                run(
                  () =>
                    lookup({
                      listingId,
                      consent,
                      expectedProvider: capabilities?.provider,
                    }),
                  "Address lookup finished. Inspect the match before confirming.",
                )
              }
            >
              {busy ? "Finding address…" : "Find address match"}
            </Button>
          </div>
          {state?.status === "failed" && (
            <p role="alert" className={styles.warning}>
              No matching street number, state and ZIP was confirmed. Check the
              address or contact support. A city center will not be used as a
              property pin.
            </p>
          )}
          {state?.candidates.map((c, i) => (
            <div key={`${state.generation}-${i}`} className={styles.candidate}>
              <strong>{c.label}</strong>
              <p className={styles.note}>
                Provider: {c.provider} · Confirm only if this is the same
                property. Geocoding is an estimated address location.
              </p>
              <div>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        confirm({
                          listingId,
                          generation: state.generation,
                          candidate: i,
                        }),
                      "Location confirmed. Request staff review of the new content revision.",
                    )
                  }
                >
                  Confirm this property address
                </Button>
              </div>
            </div>
          ))}
        </Panel>
      )}
      {me?.role === "admin" && (
        <details className={`ds-panel ${styles.details}`}>
          <summary>Staff: correct a minor address error</summary>
          <div className={styles.detailsBody}>
            <p className={styles.note}>
              Street number, city, state and ZIP must remain the same. This
              removes the old map point and approval until a new address match
              is confirmed and reviewed.
            </p>
            <Field label="Corrected street address">
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                maxLength={300}
              />
            </Field>
            <Field label="Private audit note">
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={2000}
              />
            </Field>
            <div>
              <Button
                variant="secondary"
                disabled={busy || !address.trim() || note.trim().length < 10}
                onClick={() =>
                  run(
                    () =>
                      correct({
                        listingId,
                        address,
                        city: listing.city,
                        state: listing.state,
                        zip: listing.zip,
                        note,
                      }),
                    "Correction recorded. Confirm a new provider match before requesting review.",
                  )
                }
              >
                Record address correction
              </Button>
            </div>
          </div>
        </details>
      )}
      {me?.role === "admin" && <LocationHistory listingId={listingId} />}
      <div>
        <ActionLink
          variant="ghost"
          className={styles.back}
          href="/dashboard/support"
        >
          Contact support about this location
        </ActionLink>
      </div>
    </div>
  );
}

function LocationHistory({ listingId }: { listingId: Id<"listings"> }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.geo.history,
    { listingId },
    { initialNumItems: 10 },
  );
  return (
    <details className={`ds-panel ${styles.details}`}>
      <summary>Private location audit</summary>
      <div className={styles.detailsBody}>
        {results.map((r, i) => (
          <div key={`${r.createdAt}-${i}`} className={styles.auditRow}>
            <strong>
              {r.action} · {new Date(r.createdAt).toLocaleString()}
            </strong>
            <p>{r.note}</p>
            <small>Actor: {r.actorId}</small>
          </div>
        ))}
        {status === "CanLoadMore" && (
          <Button variant="secondary" onClick={() => loadMore(10)}>
            Older location changes
          </Button>
        )}
      </div>
    </details>
  );
}
