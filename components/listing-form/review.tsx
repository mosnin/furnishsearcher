import type { ReactNode } from "react";
import { Pencil } from "lucide-react";
import { ListingThumb } from "@/components/bookings/media";
import { tagLabel, stateName } from "@/lib/taxonomy";
import { formatUtc } from "@/components/listing/dates";
import { CANCELLATION_POLICIES, dateInputToUtc, type ListingFormValues, type StepId } from "./schema";

const usd = (s: string) =>
  s.trim() === "" ? "None" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(s));

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="col-span-2 break-words text-foreground">{children}</dd>
    </div>
  );
}

function Block({ title, step, onEdit, children }: { title: string; step: StepId; onEdit: (s: StepId) => void; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border p-4">
      <div className="mb-1 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        <button
          type="button"
          onClick={() => onEdit(step)}
          className="press inline-flex min-h-[40px] items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Edit ${title.toLowerCase()}`}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
        </button>
      </div>
      <dl className="divide-y divide-border">{children}</dl>
    </section>
  );
}

export function ReviewStep({ values, onEdit, isEdit }: { values: ListingFormValues; onEdit: (s: StepId) => void; isEdit: boolean }) {
  const from = dateInputToUtc(values.availableFrom);
  const policy = CANCELLATION_POLICIES.find((p) => p.id === values.cancellationPolicy);
  return (
    <div>
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-foreground">Review {isEdit ? "your changes" : "and submit"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {isEdit
            ? "Check everything before saving."
            : "New listings are reviewed by our team before they appear in search. You'll get a notification when it's approved."}
        </p>
      </div>
      <div className="grid gap-4">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {values.photos.slice(0, 5).map((p, i) => (
            <ListingThumb key={p.value} src={p.url} alt={i === 0 ? "Cover photo" : `Photo ${i + 1}`} sizes="160px" className="aspect-[4/3] rounded-lg" />
          ))}
        </div>
        <Block title="Basics" step="basics" onEdit={onEdit}>
          <Row label="Title">{values.title || "Not set"}</Row>
          <Row label="Type">{values.propertyType || "Not set"}</Row>
          <Row label="Description">
            <span className="line-clamp-3">{values.description || "Not set"}</span>
          </Row>
        </Block>
        <Block title="Location" step="location" onEdit={onEdit}>
          <Row label="Address">{values.address || "Not set"}</Row>
          <Row label="City">
            {values.city}
            {values.state ? `, ${stateName(values.state)}` : ""} {values.zip}
          </Row>
        </Block>
        <Block title="Details" step="details" onEdit={onEdit}>
          <Row label="Rent">{usd(values.price)} / month</Row>
          <Row label="Space">
            {values.bedrooms === "0" ? "Studio" : `${values.bedrooms} bed`} · {values.bathrooms} bath · up to {values.maxGuests} guests
          </Row>
          <Row label="Available">{from ? formatUtc(from) : "Not set"}</Row>
          <Row label="Included">
            {[values.petFriendly && "Pets allowed", values.utilitiesIncluded && "Utilities", values.parkingIncluded && "Parking", ...values.amenities]
              .filter(Boolean)
              .join(", ") || "Nothing selected"}
          </Row>
        </Block>
        <Block title="Photos and tags" step="tags" onEdit={onEdit}>
          <Row label="Photos">{values.photos.length}</Row>
          <Row label="Tags">{values.tags.length ? values.tags.map(tagLabel).join(", ") : "None"}</Row>
        </Block>
        <Block title="Stay terms" step="terms" onEdit={onEdit}>
          <Row label="Stay">
            {values.minStay} month minimum{values.maxStay ? `, ${values.maxStay} month maximum` : ""}
          </Row>
          <Row label="Deposit">{usd(values.securityDeposit)}</Row>
          <Row label="Cleaning fee">{usd(values.cleaningFee)}</Row>
          <Row label="Cancellation">{policy?.label}</Row>
          <Row label="House rules">{values.houseRules.trim() ? <span className="line-clamp-2">{values.houseRules}</span> : "None"}</Row>
          <Row label="Check-in">{values.checkInInstructions.trim() ? "Added (private until confirmed)" : "None"}</Row>
        </Block>
      </div>
    </div>
  );
}
