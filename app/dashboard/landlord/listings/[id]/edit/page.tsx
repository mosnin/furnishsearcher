"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { normalizeState, REGIONS } from "@/lib/locations";
import { OWNER_AMENITIES } from "@/lib/utils";
import {
  ActionLink,
  Button,
  Empty,
  Input,
} from "@/components/ui-system/primitives";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CaretLeft, CaretRight } from "@/components/icons";
import { ListingPhotoEditor } from "@/components/listing-photo-editor";
import { ListingVideoEditor } from "@/components/listing-video-editor";
import { photoAssetsFromDrafts, type PhotoDraft } from "@/lib/photos";
import { ListingDetailsEditor } from "@/components/listing-details-editor";
import {
  AmenityGrid,
  ChoiceField,
  Field,
  FieldRow,
  FormNote,
  FormSection,
  ListingFormShell,
  ToggleRow,
  listingFormStyles as ui,
} from "@/components/listing-form";
import {
  BATHROOM_OPTIONS,
  BEDROOM_OPTIONS,
  MIN_STAY_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
} from "@/lib/listing-form-options";
import {
  emptyListingDetails,
  validateListingDetails,
  type ListingDetails,
} from "@/lib/listing-details";
import { errorMessage } from "@/lib/errors";

interface FormData {
  unitName: string;
  details: ListingDetails;
  title: string;
  propertyType: string;
  description: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  bedrooms: number;
  bathrooms: number;
  maxOccupancy: string;
  price: number;
  minStay: number;
  availableFrom: string;
  amenities: string[];
  petFriendly: boolean;
  utilitiesIncluded: boolean;
  parkingIncluded: boolean;
  photos: PhotoDraft[];
}

const STEPS = [
  {
    label: "Basic information",
    description: "The title, type and description travelers read first.",
  },
  {
    label: "Location",
    description: "The address travelers see once a stay is agreed.",
  },
  {
    label: "Rent, rooms and details",
    description: "Monthly rent, availability, rooms and house rules.",
  },
  {
    label: "Features and amenities",
    description: "The essentials included with the home.",
  },
  {
    label: "Photos and video",
    description: "Clear photos of every space, and an optional video tour.",
  },
];

export default function EditListingPage() {
  const router = useRouter();
  const params = useParams();
  const listingId = params.id as string;

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const [videoBusy, setVideoBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    // Move focus to the heading only when the step actually changes, so the
    // first render (run twice under Strict Mode) leaves focus alone.
    if (shownStep.current === step) return;
    shownStep.current = step;
    heading.current?.focus();
  }, [step]);

  const listing = useQuery(
    api.listings.getById,
    listingId ? { id: listingId as Id<"listings"> } : "skip",
  );

  const updateMutation = useMutation(api.listings.update);

  // Pre-fill form when listing data arrives
  useEffect(() => {
    if (listing?.canManage && !form) {
      const availableDate = new Date(listing.availableFrom);
      const yyyy = availableDate.getUTCFullYear();
      const mm = String(availableDate.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(availableDate.getUTCDate()).padStart(2, "0");

      setForm({
        details: listing.details ?? emptyListingDetails(),
        unitName: listing.unitName ?? "",
        title: listing.title,
        propertyType: listing.propertyType,
        description: listing.description,
        address: listing.address,
        city: listing.city,
        state: listing.state,
        zip: listing.zip,
        bedrooms: listing.bedrooms,
        bathrooms: listing.bathrooms,
        maxOccupancy: listing.maxOccupancy ? String(listing.maxOccupancy) : "",
        price: listing.price,
        minStay: listing.minStay,
        availableFrom: `${yyyy}-${mm}-${dd}`,
        amenities: listing.amenities,
        petFriendly: listing.petFriendly,
        utilitiesIncluded: listing.utilitiesIncluded,
        parkingIncluded: listing.parkingIncluded,
        photos: listing.photoDrafts ?? [],
      });
    }
  }, [listing, form]);

  function update<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function toggleAmenity(amenity: string) {
    setForm((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        amenities: prev.amenities.includes(amenity)
          ? prev.amenities.filter((a) => a !== amenity)
          : [...prev.amenities, amenity],
      };
    });
  }

  function validateStep(): boolean {
    if (!form) return false;
    if (step === 1) {
      if (!form.title.trim()) {
        toast.error("Add a listing title.");
        return false;
      }
      if (!form.propertyType) {
        toast.error("Choose a property type.");
        return false;
      }
      if (!form.description.trim()) {
        toast.error("Add a property description.");
        return false;
      }
    }
    if (step === 2) {
      if (!form.address.trim()) {
        toast.error("Enter the street address.");
        return false;
      }
      if (!form.city.trim()) {
        toast.error("Enter the city.");
        return false;
      }
      if (!Object.hasOwn(REGIONS, normalizeState(form.state))) {
        toast.error("Select a country or US state.");
        return false;
      }
      if (!form.zip.trim()) {
        toast.error("Enter the postal code.");
        return false;
      }
    }
    if (step === 3) {
      if (!form.price || form.price <= 0) {
        toast.error("Enter a monthly rent above $0.");
        return false;
      }
      if (!form.availableFrom) {
        toast.error("Choose the date the home is available.");
        return false;
      }
      try {
        validateListingDetails(form.details);
      } catch (error) {
        toast.error(errorMessage(error, "Review the property details."));
        return false;
      }
    }
    return true;
  }

  function nextStep() {
    if (validateStep()) setStep((s) => Math.min(s + 1, STEPS.length));
  }

  function prevStep() {
    setStep((s) => Math.max(s - 1, 1));
  }

  async function handleSubmit() {
    if (!form) return;
    setSubmitting(true);
    try {
      const photoAssets = photoAssetsFromDrafts(form.photos);
      await updateMutation({
        id: listingId as Id<"listings">,
        ...(listing?.propertyGroupId ? { unitName: form.unitName } : {}),
        title: form.title.trim(),
        description: form.description.trim(),
        propertyType: form.propertyType,
        address: form.address.trim(),
        city: form.city.trim(),
        state: normalizeState(form.state),
        zip: form.zip.trim(),
        details: validateListingDetails(form.details),
        price: Number(form.price),
        bedrooms: Number(form.bedrooms),
        bathrooms: Number(form.bathrooms),
        maxOccupancy: form.maxOccupancy ? Number(form.maxOccupancy) : null,
        minStay: Number(form.minStay),
        availableFrom: new Date(form.availableFrom).getTime(),
        amenities: form.amenities,
        petFriendly: form.petFriendly,
        utilitiesIncluded: form.utilitiesIncluded,
        parkingIncluded: form.parkingIncluded,
        photos: [],
        photoAssets,
      });
      toast.success(
        "Listing saved. Changed content goes to staff review before it shows.",
      );
      router.push("/dashboard/landlord/listings");
    } catch (err) {
      toast.error(errorMessage(err, "Could not save the listing. Try again."));
    } finally {
      setSubmitting(false);
    }
  }

  const busy = photoBusy || videoBusy;

  if (listing === null || (listing !== undefined && !listing.canManage)) {
    return (
      <div className="ds-page">
        <Empty
          title="Listing unavailable for editing"
          action={
            <ActionLink href="/dashboard/landlord/listings">
              Back to listings
            </ActionLink>
          }
        >
          This listing is missing or you do not manage it.
        </Empty>
      </div>
    );
  }

  if (listing === undefined || !form) {
    return (
      <div className={ui.shell} role="status" aria-label="Loading listing…">
        <span className="ds-skeleton" style={{ width: 120, height: 12 }} />
        <span
          className="ds-skeleton"
          style={{ width: 220, height: 22, marginTop: 10 }}
        />
        <span
          className="ds-skeleton"
          style={{ height: 260, marginTop: 24, borderRadius: 12 }}
        />
      </div>
    );
  }

  const locked = !!(listing.firstPublishedAt || listing.propertyGroupId);
  const current = STEPS[step - 1];
  return (
    <ListingFormShell
      eyebrow={`${listing.title} · Step ${step} of ${STEPS.length}`}
      title={current.label}
      description={current.description}
      step={step}
      steps={STEPS.length}
      closeHref="/dashboard/landlord/listings"
      closeLabel="Cancel"
      headingRef={heading}
      footer={
        <>
          {step > 1 && (
            <Button variant="secondary" onClick={prevStep} disabled={busy}>
              <CaretLeft size={14} />
              Back
            </Button>
          )}
          {step < STEPS.length ? (
            <Button onClick={nextStep}>
              Continue
              <CaretRight size={14} />
            </Button>
          ) : (
            <Button onClick={handleSubmit} disabled={submitting || busy}>
              {submitting ? "Saving…" : "Save changes"}
            </Button>
          )}
        </>
      }
    >
      {step === 1 && (
        <>
          {listing.propertyGroupId && (
            <Field label="Unit name">
              <Input
                value={form.unitName}
                maxLength={80}
                onChange={(e) => update("unitName", e.target.value)}
              />
            </Field>
          )}
          <Field label="Listing title">
            <Input
              value={form.title}
              onChange={(e) => update("title", e.target.value)}
            />
          </Field>
          <ChoiceField
            label="Property type"
            value={form.propertyType}
            onValueChange={(v) => update("propertyType", v)}
            options={PROPERTY_TYPE_OPTIONS}
            placeholder="Choose a property type"
          />
          <Field label="Description">
            <Textarea
              rows={6}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
            />
          </Field>
        </>
      )}

      {step === 2 && (
        <>
          <FormNote>
            {locked
              ? "A published property’s address is locked. Contact support for corrections; a different property needs a new listing. "
              : ""}
            <Link
              className={ui.inlineLink}
              href={`/dashboard/landlord/listings/${listingId}/location`}
            >
              Confirm or review the map location
            </Link>
          </FormNote>
          <Field label="Street address">
            <Input
              disabled={locked}
              value={form.address}
              onChange={(e) => update("address", e.target.value)}
            />
          </Field>
          <FieldRow>
            <Field label="City">
              <Input
                value={form.city}
                disabled={locked}
                onChange={(e) => update("city", e.target.value)}
              />
            </Field>
            <Field label="Country or US state">
              <Input
                maxLength={60}
                list="listing-regions"
                value={form.state}
                disabled={locked}
                onChange={(e) => update("state", e.target.value)}
              />
              <datalist id="listing-regions">
                {Object.entries(REGIONS).map(([key, name]) => (
                  <option key={key} value={key}>{name}</option>
                ))}
              </datalist>
            </Field>
          </FieldRow>
          <Field label="Postal code" className={ui.narrow}>
            <Input
              disabled={locked}
              maxLength={12}
              autoComplete="postal-code"
              value={form.zip}
              onChange={(e) => update("zip", e.target.value)}
            />
          </Field>
        </>
      )}

      {step === 3 && (
        <>
          <FieldRow>
            <Field label="Monthly rent (USD)">
              <span className={ui.money}>
                <span aria-hidden="true">$</span>
                <Input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={form.price || ""}
                  onChange={(e) => update("price", Number(e.target.value))}
                />
              </span>
            </Field>
            <ChoiceField
              label="Minimum stay"
              value={String(form.minStay)}
              onValueChange={(v) => update("minStay", Number(v))}
              options={MIN_STAY_OPTIONS}
            />
          </FieldRow>
          <FieldRow>
            <Field label="Available from">
              <Input
                type="date"
                value={form.availableFrom}
                onChange={(e) => update("availableFrom", e.target.value)}
              />
            </Field>
            <Field label="Maximum occupants" optional>
              <Input
                type="number"
                min={1}
                max={30}
                value={form.maxOccupancy}
                onChange={(e) => update("maxOccupancy", e.target.value)}
                placeholder="Not specified"
              />
            </Field>
          </FieldRow>
          <FieldRow>
            <ChoiceField
              label="Bedrooms"
              value={String(form.bedrooms)}
              onValueChange={(v) => update("bedrooms", Number(v))}
              options={BEDROOM_OPTIONS}
            />
            <ChoiceField
              label="Bathrooms"
              value={String(form.bathrooms)}
              onValueChange={(v) => update("bathrooms", Number(v))}
              options={BATHROOM_OPTIONS}
            />
          </FieldRow>
          <ListingDetailsEditor
            value={form.details}
            onChange={(details) => update("details", details)}
            listingId={listing._id}
            tags={listing.tags}
          />
        </>
      )}

      {step === 4 && (
        <>
          <div className={ui.toggles}>
            <ToggleRow
              title="Pet friendly"
              description="Cats or dogs are allowed"
              checked={form.petFriendly}
              onCheckedChange={(v) => update("petFriendly", v)}
            />
            <ToggleRow
              title="Utilities included"
              description="Electricity, gas and water are included in rent"
              checked={form.utilitiesIncluded}
              onCheckedChange={(v) => update("utilitiesIncluded", v)}
            />
            <ToggleRow
              title="Parking included"
              description="Off-street or garage parking is available"
              checked={form.parkingIncluded}
              onCheckedChange={(v) => update("parkingIncluded", v)}
            />
          </div>
          <AmenityGrid
            options={OWNER_AMENITIES}
            selected={form.amenities}
            onToggle={toggleAmenity}
          />
        </>
      )}

      {step === 5 && (
        <>
          <FormSection title="Photos">
            <ListingPhotoEditor
              photos={form.photos}
              onChange={(photos) => update("photos", photos)}
              busy={photoBusy}
              onBusyChange={setPhotoBusy}
            />
          </FormSection>
          <ListingVideoEditor
            listingId={listingId as Id<"listings">}
            listingTitle={listing.title}
            live={listing.isPublic}
            onBusyChange={setVideoBusy}
          />
        </>
      )}
    </ListingFormShell>
  );
}
