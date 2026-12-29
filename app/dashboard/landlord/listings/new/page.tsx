"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation, useConvexAuth } from "convex/react";
import { api } from "@/convex/_generated/api";
import { normalizeState, REGIONS } from "@/lib/locations";
import { OWNER_AMENITIES } from "@/lib/utils";
import { amenityLabel } from "@/lib/search-options";
import { Button, CheckField, Input } from "@/components/ui-system/primitives";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { CaretLeft, CaretRight } from "@/components/icons";
import { ListingPhotoEditor } from "@/components/listing-photo-editor";
import { photoAssetsFromDrafts, type PhotoDraft } from "@/lib/photos";
import {
  AmenityGrid,
  ChoiceField,
  Field,
  FieldRow,
  FormNote,
  ListingFormShell,
  ReviewList,
  ToggleRow,
  listingFormStyles as ui,
} from "@/components/listing-form";
import {
  BATHROOM_OPTIONS,
  BEDROOM_OPTIONS,
  MIN_STAY_OPTIONS,
  PROPERTY_TYPE_OPTIONS,
} from "@/lib/listing-form-options";

import { ListingDetailsEditor } from "@/components/listing-details-editor";
import {
  emptyListingDetails,
  validateListingDetails,
  type ListingDetails,
} from "@/lib/listing-details";
import { useAuthState, useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";

interface FormData {
  details: ListingDetails;
  // Step 1
  title: string;
  propertyType: string;
  description: string;
  // Step 2
  address: string;
  city: string;
  state: string;
  zip: string;
  // Step 3
  bedrooms: number;
  bathrooms: number;
  maxOccupancy: string;
  price: number;
  minStay: number;
  availableFrom: string;
  // Step 4
  amenities: string[];
  petFriendly: boolean;
  utilitiesIncluded: boolean;
  parkingIncluded: boolean;
  // Step 5
  photos: PhotoDraft[];
}

const STEPS = [
  {
    id: 1,
    label: "Tell us about your property",
    description: "Give travelers a clear first impression of their next home.",
  },
  {
    id: 2,
    label: "Where is your property?",
    description:
      "Start with the address. You’ll confirm its map location after saving your draft.",
  },
  {
    id: 3,
    label: "Make room for your next guest",
    description: "Add the bedrooms and bathrooms available in this rental.",
  },
  {
    id: 4,
    label: "What makes it feel like home?",
    description:
      "Choose the features and included essentials travelers can expect.",
  },
  {
    id: 5,
    label: "Let your property speak for itself",
    description: "Add clear photos of the spaces your guests will use.",
  },
  {
    id: 6,
    label: "Set your monthly stay details",
    description: "Choose your rent, availability and minimum stay.",
  },
  {
    id: 7,
    label: "A few details worth sharing",
    description:
      "Add the policies and practical details that help travelers decide.",
  },
  {
    id: 8,
    label: "Ready for a final look?",
    description:
      "Review your property before saving. This creates a draft, not a public listing.",
  },
];

const initialForm: FormData = {
  details: emptyListingDetails(),
  title: "",
  propertyType: "",
  description: "",
  address: "",
  city: "",
  state: "",
  zip: "",
  bedrooms: 1,
  bathrooms: 1,
  maxOccupancy: "",
  price: 0,
  minStay: 1,
  availableFrom: "",
  amenities: [],
  petFriendly: false,
  utilitiesIncluded: false,
  parkingIncluded: false,
  photos: [],
};

export default function NewListingPage() {
  return (
    <Suspense
      fallback={
        <p className="ds-caption" role="status">
          Loading rental form…
        </p>
      }
    >
      <NewListingForm />
    </Suspense>
  );
}
function NewListingForm() {
  const parent = useSearchParams().get("parent"),
    { isAuthenticated } = useConvexAuth();
  const [unitName, setUnitName] = useState(""),
    [independentSpace, setIndependentSpace] = useState(false);
  const property = useQuery(
    api.units.context,
    parent && isAuthenticated
      ? {
          listingId:
            parent as import("@/convex/_generated/dataModel").Id<"listings">,
        }
      : "skip",
  );
  const router = useRouter();
  const { authUserId: userId } = useAuthState();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormData>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const convexUser = useCurrentAccount();
  const createListing = useMutation(api.listings.create);

  function update<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleAmenity(amenity: string) {
    setForm((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(amenity)
        ? prev.amenities.filter((a) => a !== amenity)
        : [...prev.amenities, amenity],
    }));
  }

  function validateStep(): boolean {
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
    if (step === 2 && !parent) {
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
    if (step === 6) {
      if (!form.price || form.price <= 0) {
        toast.error("Enter a monthly rent above $0.");
        return false;
      }
      if (!form.availableFrom) {
        toast.error("Choose the date the home is available.");
        return false;
      }
    }
    if (step === 7) {
      try {
        validateListingDetails(form.details);
      } catch (error) {
        toast.error(errorMessage(error, "Review the property details."));
        return false;
      }
    }
    return true;
  }

  const heading = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    // Move focus to the heading only when the step actually changes, so the
    // first render (run twice under Strict Mode) leaves focus alone.
    if (shownStep.current === step) return;
    shownStep.current = step;
    heading.current?.focus();
  }, [step]);

  function nextStep() {
    if (validateStep()) setStep((s) => Math.min(s + 1, STEPS.length));
  }

  function prevStep() {
    setStep((s) => Math.max(s - 1, 1));
  }

  async function handleSubmit() {
    if (!convexUser?._id) {
      toast.error("Your account is still loading. Try again in a moment.");
      return;
    }
    if (
      parent &&
      (!property?.canAdd || !unitName.trim() || !independentSpace)
    ) {
      toast.error(
        "Complete the unit name and independent space confirmation; the main property must be ready.",
      );
      return;
    }
    setSubmitting(true);
    try {
      const photoAssets = photoAssetsFromDrafts(form.photos);
      const listingId = await createListing({
        ...(parent
          ? {
              parentListingId:
                parent as import("@/convex/_generated/dataModel").Id<"listings">,
              unitName,
              independentSpace,
            }
          : {}),
        landlordId: convexUser._id,
        title: form.title.trim(),
        description: form.description.trim(),
        propertyType: form.propertyType,
        address: property?.address ?? form.address.trim(),
        city: property?.city ?? form.city.trim(),
        state: property?.state ?? normalizeState(form.state),
        zip: property?.zip ?? form.zip.trim(),
        details: validateListingDetails(form.details),
        price: Number(form.price),
        bedrooms: Number(form.bedrooms),
        bathrooms: Number(form.bathrooms),
        maxOccupancy: form.maxOccupancy ? Number(form.maxOccupancy) : undefined,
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
        parent
          ? "Unit draft created. Request publication when ready."
          : "Draft created. Confirm the address match and request publication when ready.",
      );
      router.push(
        `/dashboard/landlord/listings/${listingId}/${parent ? "units" : "location"}`,
      );
    } catch (err) {
      toast.error(
        errorMessage(err, "Failed to create listing. Please try again."),
      );
    } finally {
      setSubmitting(false);
    }
  }

  const current = STEPS[step - 1];
  const locked = !!parent;
  return (
    <ListingFormShell
      eyebrow={`Your property · Step ${step} of ${STEPS.length}`}
      title={current.label}
      description={current.description}
      step={step}
      steps={STEPS.length}
      closeHref="/dashboard/landlord/listings"
      headingRef={heading}
      notice={
        parent ? (
          <section className={ui.notice}>
            <h2>Add a rental space at {property?.title ?? "this property"}</h2>
            {property && (
              <p>
                {property.address}, {property.city}, {property.state}{" "}
                {property.zip}
              </p>
            )}
            <FormNote>
              This space inherits the shared address and map area. Add its own
              photos, rent, amenities and availability below. Each unit uses one
              active listing slot.
            </FormNote>
            {property?.issues.map((issue) => (
              <p key={issue} role="alert" className={ui.alert}>
                {issue}
              </p>
            ))}
            <Field label="Unit name">
              <Input
                maxLength={80}
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder="Garden suite or upstairs bedroom"
              />
            </Field>
            <CheckField
              checked={independentSpace}
              onCheckedChange={setIndependentSpace}
            >
              This is a distinct space that can be rented independently.
            </CheckField>
          </section>
        ) : undefined
      }
      footer={
        <>
          {step > 1 && (
            <Button variant="secondary" onClick={prevStep} disabled={photoBusy}>
              <CaretLeft size={14} />
              Back
            </Button>
          )}
          {step < STEPS.length ? (
            <Button onClick={nextStep} disabled={photoBusy}>
              Continue
              <CaretRight size={14} />
            </Button>
          ) : (
            <Button onClick={handleSubmit} disabled={submitting || photoBusy}>
              {submitting ? "Creating…" : "Save property draft"}
            </Button>
          )}
        </>
      }
    >
      {step === 1 && (
        <>
          <Field label="Listing title">
            <Input
              placeholder="Modern two-bedroom apartment in downtown Austin"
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
              placeholder="What makes the home comfortable for a monthly stay: the spaces, the neighborhood and what is close by."
              rows={6}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
            />
          </Field>
        </>
      )}

      {step === 2 && locked && (
        <p>
          Shared address: {property?.address}, {property?.city},{" "}
          {property?.state} {property?.zip}.{" "}
          <Link
            className={ui.inlineLink}
            href={`/dashboard/landlord/listings/${property?.primaryListingId ?? parent}/location`}
          >
            Manage property location
          </Link>
        </p>
      )}
      {step === 2 && !locked && (
        <>
          <Field label="Street address">
            <Input
              placeholder="123 Main St, Apt 4B"
              value={form.address}
              onChange={(e) => update("address", e.target.value)}
            />
          </Field>
          <FieldRow>
            <Field label="City">
              <Input
                placeholder="Austin"
                value={form.city}
                onChange={(e) => update("city", e.target.value)}
              />
            </Field>
            <Field label="Country or US state">
              <Input
                placeholder="Japan or TX"
                maxLength={60}
                list="listing-regions"
                value={form.state}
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
              placeholder="78701"
              maxLength={12}
              autoComplete="postal-code"
              value={form.zip}
              onChange={(e) => update("zip", e.target.value)}
            />
          </Field>
        </>
      )}

      {step === 3 && (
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
        <ListingPhotoEditor
          photos={form.photos}
          onChange={(photos) => update("photos", photos)}
          busy={photoBusy}
          onBusyChange={setPhotoBusy}
        />
      )}

      {step === 6 && (
        <>
          <FieldRow>
            <Field label="Monthly rent (USD)">
              <span className={ui.money}>
                <span aria-hidden="true">$</span>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  placeholder="2500"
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
        </>
      )}

      {step === 7 && (
        <ListingDetailsEditor
          value={form.details}
          onChange={(details) => update("details", details)}
        />
      )}

      {step === 8 && (
        <>
          <ReviewList
            rows={[
              ["Property", form.title],
              ["Type", form.propertyType],
              [
                "Location",
                parent
                  ? `${property?.address}, ${property?.city}`
                  : `${form.address}, ${form.city}, ${form.state} ${form.zip}`,
              ],
              [
                "Rooms",
                `${form.bedrooms === 0 ? "Studio" : `${form.bedrooms} bedroom${form.bedrooms === 1 ? "" : "s"}`} · ${form.bathrooms} bathroom${form.bathrooms === 1 ? "" : "s"}`,
              ],
              [
                "Monthly rent",
                new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: "USD",
                }).format(form.price),
              ],
              [
                "Minimum stay",
                `${form.minStay} month${form.minStay === 1 ? "" : "s"}`,
              ],
              ["Available from", form.availableFrom || "Not set"],
              ["Photos", String(form.photos.length)],
              ["Amenities", form.amenities.map(amenityLabel).join(", ") || "None selected"],
            ]}
          />
          <FormNote>
            You can edit this draft before requesting publication. Address
            verification and publication requirements still apply. Add a video
            tour from the edit page once the draft is saved.
          </FormNote>
        </>
      )}
    </ListingFormShell>
  );
}
