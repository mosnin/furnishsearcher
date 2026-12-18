"use client";
import { use, useState } from "react";
import {
  useConvexAuth,
  useQuery,
  useMutation,
  usePaginatedQuery,
} from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ArrowLeft, MapPin, Plus } from "@phosphor-icons/react";
import {
  ActionLink,
  Button,
  CheckField,
  Empty,
  Input,
  PageHeader,
  Panel,
  Status,
} from "@/components/ui-system/primitives";
import { Field } from "@/components/listing-form";
import { formatPrice } from "@/lib/utils";
import styles from "./page.module.css";
import { toast } from "sonner";
import { errorMessage } from "@/lib/errors";
export default function PropertyUnits({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params),
    listingId = id as Id<"listings">,
    { isAuthenticated } = useConvexAuth();
  const context = useQuery(
    api.units.context,
    isAuthenticated ? { listingId } : "skip",
  );
  const units = usePaginatedQuery(
    api.units.mine,
    context ? { listingId } : "skip",
    { initialNumItems: 10 },
  );
  const audit = usePaginatedQuery(
    api.units.history,
    context ? { listingId } : "skip",
    { initialNumItems: 10 },
  );
  const attach = useMutation(api.units.attachExisting),
    hide = useMutation(api.listings.unpublish),
    publish = useMutation(api.listings.publish);
  const [existing, setExisting] = useState(""),
    [name, setName] = useState(""),
    [independent, setIndependent] = useState(false),
    [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e, "Could not update unit."));
    } finally {
      setBusy(false);
    }
  }
  if (!context)
    return (
      <div className="ds-page">
        <p role="status" className="ds-caption">
          Loading property units…
        </p>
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
        title="Property units"
        description={`${context.title} · ${context.unitCount} rental ${context.unitCount === 1 ? "space" : "spaces"} · ${context.address}, ${context.city}, ${context.state} ${context.zip}`}
        action={
          context.canAdd ? (
            <ActionLink
              variant="primary"
              href={`/dashboard/landlord/listings/new?parent=${context.primaryListingId}`}
            >
              <Plus size={14} />
              Add another rental space
            </ActionLink>
          ) : undefined
        }
      />
      <div className={styles.intro}>
        <p>
          Each space has its own rent, photos, calendar, inquiries and reviews.
          Hiding one leaves other units available. Accepting a stay blocks only
          that unit: coordinate whole-home and room calendars if their physical
          spaces overlap. Each active unit uses one plan slot (Pro: five;
          Premium: unlimited).
        </p>
        <ActionLink
          href={`/dashboard/landlord/listings/${context.primaryListingId}/location`}
        >
          <MapPin size={14} />
          Manage shared property location
        </ActionLink>
      </div>
      {!context.canAdd && context.issues.length > 0 && (
        <div role="status" className={styles.issues}>
          <strong>Before adding units</strong>
          <ul>
            {context.issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
      <Panel>
        <ul className={styles.units}>
          {units.results.map((unit) => (
            <li key={unit._id}>
              <div className={styles.unitText}>
                <div className={styles.unitTitle}>
                  <strong>
                    {unit.unitName ?? "Main rental space"} · {unit.title}
                  </strong>
                  <Status
                    tone={unit.status === "active" ? "positive" : "neutral"}
                  >
                    {unit.status.charAt(0).toUpperCase() + unit.status.slice(1)}
                  </Status>
                </div>
                <small>
                  {formatPrice(unit.price)}/month · {unit.publicId}
                </small>
                {unit.publication.issues.length > 0 && (
                  <ul className={styles.unitIssues}>
                    {unit.publication.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className={styles.unitActions}>
                <ActionLink variant="ghost" href={`/listings/${unit._id}`}>
                  Preview
                </ActionLink>
                <ActionLink
                  variant="ghost"
                  href={`/dashboard/landlord/listings/${unit._id}/availability`}
                >
                  Calendar
                </ActionLink>
                <ActionLink
                  href={`/dashboard/landlord/listings/${unit._id}/edit`}
                >
                  Edit
                </ActionLink>
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={() =>
                    run(
                      () =>
                        unit.publication.requested
                          ? hide({ id: unit._id })
                          : publish({ id: unit._id }),
                      unit.publication.requested
                        ? "Unit hidden"
                        : "Publication requested",
                    )
                  }
                >
                  {unit.publication.requested
                    ? "Hide unit"
                    : "Request publication"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {units.status === "CanLoadMore" && (
          <footer className="ds-widget-footer">
            <Button variant="secondary" onClick={() => units.loadMore(10)}>
              More units
            </Button>
          </footer>
        )}
      </Panel>
      {context.canAdd && (
        <Panel className={styles.group}>
          <header>
            <h2>Group an existing listing</h2>
            <p>
              Enter its listing ID (the last part of its dashboard URL). It must
              belong to you and have exactly the same address. Its history
              remains attached to that listing, and staff must review its
              content again.
            </p>
          </header>
          <div className={styles.groupFields}>
            <Field label="Existing listing ID">
              <Input
                value={existing}
                onChange={(e) => setExisting(e.target.value)}
              />
            </Field>
            <Field label="Unit name">
              <Input
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
          <CheckField checked={independent} onCheckedChange={setIndependent}>
            This is a distinct space that can be rented independently.
          </CheckField>
          <div>
            <Button
              disabled={
                busy || !existing.trim() || !name.trim() || !independent
              }
              onClick={() =>
                run(
                  () =>
                    attach({
                      parentListingId: context.primaryListingId,
                      listingId: existing.trim() as Id<"listings">,
                      unitName: name,
                      independentSpace: independent,
                    }),
                  "Existing listing grouped; review required",
                )
              }
            >
              Group existing space
            </Button>
          </div>
        </Panel>
      )}
      <Panel className={styles.history}>
        <header>
          <h2>Property history</h2>
        </header>
        {audit.results.length === 0 ? (
          <Empty title="No history yet">
            Unit changes and groupings appear here.
          </Empty>
        ) : (
          <ul>
            {audit.results.map((event, i) => (
              <li key={`${event.createdAt}-${i}`}>
                <time>{new Date(event.createdAt).toLocaleString()}</time>
                <span>{event.note}</span>
              </li>
            ))}
          </ul>
        )}
        {audit.status === "CanLoadMore" && (
          <footer className="ds-widget-footer">
            <Button variant="secondary" onClick={() => audit.loadMore(10)}>
              More history
            </Button>
          </footer>
        )}
      </Panel>
    </div>
  );
}
