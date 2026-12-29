"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, usePaginatedQuery } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { X } from "@/components/icons";
import { api } from "@/convex/_generated/api";
import { userError } from "@/convex/lib/errors";
import { useCurrentAccount } from "@/components/auth/use-account";
import { AMENITIES, PROPERTY_TYPES, formatPrice } from "@/lib/utils";
import { amenityLabel, propertyTypeLabel } from "@/lib/search-options";
import { REGION_KEYS, getCitiesByState } from "@/lib/cities";
import { REGIONS } from "@/lib/locations";
import { DAY, validateStay } from "@/lib/stays";
import { prepareCriteria } from "@/lib/housing";
import { errorMessage } from "@/lib/errors";

type Criteria = Omit<FunctionArgs<typeof api.housingRequests.preview>, "paginationOpts">;
type Traveler = { name: string; moveIn: string; moveOut: string; workplace: string };

const EMPTY_TRAVELER: Traveler = { name: "", moveIn: "", moveOut: "", workplace: "" };
const SEPARATE_AMENITIES = ["Pet Friendly", "Parking", "Utilities Included"];

function MatchPreview({ criteria }: { criteria: Criteria }) {
  const { results, status, loadMore } = usePaginatedQuery(api.housingRequests.preview, criteria, {
    initialNumItems: 50,
  });
  return (
    <div className="w-housing-preview" aria-live="polite">
      <h3>Properties matching these dates</h3>
      {status === "LoadingFirstPage" ? (
        <p>Checking properties…</p>
      ) : (
        <>
          <p>
            {results.length} matching {results.length === 1 ? "property" : "properties"}
            {status === "Exhausted" ? " found." : " found so far."} Your request is checked against every active
            property when you submit it.
          </p>
          {results.length > 0 && (
            <ul>
              {results.slice(0, 5).map((p) => (
                <li key={p.listingId}>
                  <Link href={`/listings/${p.listingId}`} target="_blank" rel="noreferrer">
                    <span>
                      {p.title} · {p.city}, {p.state}
                    </span>
                    <span>{formatPrice(p.price)}/mo</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {status === "CanLoadMore" && (
            <button type="button" className="w-outline-button" onClick={() => loadMore(50)}>
              Find more matches
            </button>
          )}
          {status === "LoadingMore" && <p>Checking more properties…</p>}
          {status === "Exhausted" && results.length === 0 && (
            <p>
              Try adding nearby cities or adjusting your requirements. You can still submit a request for properties
              listed later.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Check({
  checked,
  onChange,
  children,
  required,
}: {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <label className="w-check">
      <input
        type="checkbox"
        checked={checked}
        required={required}
        onChange={onChange ? (event) => onChange(event.target.checked) : undefined}
      />
      <span>{children}</span>
    </label>
  );
}

export function HousingRequestForm() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const user = useCurrentAccount();
  const create = useMutation(api.housingRequests.create);
  const createAgency = useMutation(api.housingRequests.createAgency);
  const [kind, setKind] = useState<"traveler" | "agency">("traveler");
  const [agencyName, setAgencyName] = useState("");
  const [state, setState] = useState("");
  const [city, setCity] = useState("");
  const [nearby, setNearby] = useState("");
  const [moveIn, setMoveIn] = useState("");
  const [moveOut, setMoveOut] = useState("");
  const [budget, setBudget] = useState("");
  const [bedrooms, setBedrooms] = useState("1");
  const [occupants, setOccupants] = useState("1");
  const [type, setType] = useState("");
  const [pets, setPets] = useState(false);
  const [utilities, setUtilities] = useState(false);
  const [parking, setParking] = useState(false);
  const [amenities, setAmenities] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [workplace, setWorkplace] = useState("");
  const [allowUnmatched, setAllowUnmatched] = useState(false);
  const [contact, setContact] = useState<"platform" | "phone">("platform");
  const [travelers, setTravelers] = useState<Traveler[]>([EMPTY_TRAVELER]);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [preview, setPreview] = useState<Criteria | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(0);
  const cities = useMemo(() => getCitiesByState(state), [state]);
  const today = new Date().toISOString().slice(0, 10);

  function criteriaFor(traveler?: Traveler): Criteria {
    const start = Date.parse(traveler?.moveIn || moveIn);
    const end = Date.parse(traveler?.moveOut || moveOut);
    validateStay(start, end);
    if (!city.trim() || !state || !Number(budget)) throw userError("Enter a city, region and monthly budget.");
    return prepareCriteria({
      city,
      state,
      moveInDate: start,
      moveOutDate: end,
      duration: Math.ceil((end - start) / (30 * DAY)),
      maxBudget: Number(budget),
      bedrooms: Number(bedrooms),
      occupants: Number(occupants),
      propertyType: type || undefined,
      petFriendly: pets,
      utilitiesIncluded: utilities,
      parkingIncluded: parking,
      amenities,
      nearbyCities: nearby
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean),
      description,
      workplace: traveler?.workplace || workplace,
      contactPreference: contact,
      allowUnmatched,
    });
  }

  function updateTraveler(index: number, key: keyof Traveler, value: string) {
    setTravelers((current) => current.map((t, i) => (i === index ? { ...t, [key]: value } : t)));
    setPreview(null);
  }

  function showPreview() {
    setError("");
    try {
      setPreview(criteriaFor(kind === "agency" ? travelers[previewIndex] : undefined));
    } catch (e) {
      setError(errorMessage(e, "Check your request details."));
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!user) {
      setError("Finish setting up your account before submitting.");
      return;
    }
    setBusy(true);
    try {
      if (kind === "agency") {
        const criteria = criteriaFor(travelers[0]);
        const ids = await createAgency({
          ...criteria,
          userId: user._id,
          agencyName,
          travelers: travelers.map((t) => ({
            name: t.name,
            moveInDate: Date.parse(t.moveIn || moveIn),
            moveOutDate: Date.parse(t.moveOut || moveOut),
            workplace: t.workplace || workplace,
          })),
        });
        setSubmitted(ids.length);
      } else {
        await create({ ...criteriaFor(), userId: user._id });
        setSubmitted(1);
      }
    } catch (e) {
      setError(errorMessage(e, "We could not submit your request. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    return (
      <section className="w-form-panel w-form-done" role="status">
        <h2>{submitted === 1 ? "Request submitted" : `${submitted} requests submitted`}</h2>
        <p>
          We are checking your requirements against active properties. Owners with a match see your request in
          their dashboard and can reply to you.
        </p>
        <div className="public-content-actions">
          <Link className="w-black-button" href="/dashboard/housing-requests">
            Track my requests
          </Link>
          <Link className="w-outline-button" href="/search">
            Browse rentals
          </Link>
        </div>
      </section>
    );
  }

  if (isLoading) {
    return (
      <div className="w-form-panel w-referral-loading" role="status" aria-label="Loading your account">
        <span className="t-skeleton" />
        <span className="t-skeleton" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="w-form-panel w-form-done">
        <h2>Sign in to submit a request</h2>
        <p>Create an account or sign in to send your request to property owners.</p>
        <div className="public-content-actions">
          <Link className="w-black-button" href="/sign-up?redirect=%2Fhousing-request">
            Create an account
          </Link>
          <Link className="w-outline-button" href="/sign-in?redirect=%2Fhousing-request">
            Sign in
          </Link>
        </div>
      </section>
    );
  }

  return (
    <form
      className="w-form w-form-panel w-housing-form"
      onSubmit={submit}
      onChange={() => setPreview(null)}
      aria-describedby={error ? "request-error" : undefined}
    >
      <fieldset className="w-form-fieldset">
        <legend>I am submitting as</legend>
        <div className="w-segmented" role="group" aria-label="I am submitting as">
          {(
            [
              ["traveler", "Traveler"],
              ["agency", "Agency"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={kind === value}
              onClick={() => {
                setKind(value);
                setPreview(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {kind === "agency" && (
          <label className="ds-field">
            <span>Agency name</span>
            <input
              className="ds-input"
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
              required
              maxLength={150}
            />
          </label>
        )}
      </fieldset>

      <fieldset className="w-form-fieldset">
        <legend>Location</legend>
        <div className="w-form-row">
          <label className="ds-field">
            <span>Country or US state</span>
            <select
              className="ds-input"
              value={state}
              onChange={(e) => {
                setState(e.target.value);
                setCity("");
              }}
              required
            >
              <option value="">Select country or US state</option>
              {REGION_KEYS.map((s) => (
                <option key={s} value={s}>
                  {REGIONS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="ds-field">
            <span>City</span>
            <input
              className="ds-input"
              list="request-cities"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
              maxLength={100}
              placeholder="Enter any city"
            />
            <datalist id="request-cities">
              {cities.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="ds-field">
          <span>
            Nearby cities <small>(optional)</small>
          </span>
          <input
            className="ds-input"
            value={nearby}
            onChange={(e) => setNearby(e.target.value)}
            placeholder="Up to five, separated by commas"
            aria-describedby="nearby-hint"
          />
          <span id="nearby-hint" className="w-form-hint">
            Cities must be in the selected region.
          </span>
        </label>
        <label className="ds-field">
          <span>
            Workplace or hospital <small>(optional)</small>
          </span>
          <input
            className="ds-input"
            value={workplace}
            onChange={(e) => setWorkplace(e.target.value)}
            maxLength={200}
          />
        </label>
      </fieldset>

      <fieldset className="w-form-fieldset">
        <legend>Stay dates</legend>
        <div className="w-form-row">
          <label className="ds-field">
            <span>Move-in</span>
            <input
              className="ds-input"
              type="date"
              value={moveIn}
              min={today}
              onChange={(e) => setMoveIn(e.target.value)}
              required
            />
          </label>
          <label className="ds-field">
            <span>Move-out</span>
            <input
              className="ds-input"
              type="date"
              value={moveOut}
              min={moveIn || today}
              onChange={(e) => setMoveOut(e.target.value)}
              required
            />
          </label>
        </div>
        <p className="w-form-hint">Monthly stays of at least 30 days.</p>
      </fieldset>

      {kind === "agency" && (
        <fieldset className="w-form-fieldset">
          <legend>Travelers</legend>
          <p className="w-form-hint">
            Each traveler gets a separate request. The housing requirements below apply to everyone; you can set
            individual dates and workplaces.
          </p>
          {travelers.map((t, index) => (
            <div key={index} className="w-housing-traveler">
              <div className="w-housing-traveler-head">
                <h3>Traveler {index + 1}</h3>
                {travelers.length > 1 && (
                  <button
                    type="button"
                    className="w-icon-button"
                    aria-label={`Remove traveler ${index + 1}`}
                    onClick={() => {
                      setTravelers((current) => current.filter((_, i) => i !== index));
                      setPreviewIndex(0);
                      setPreview(null);
                    }}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <label className="ds-field">
                <span>Name</span>
                <input
                  className="ds-input"
                  value={t.name}
                  onChange={(e) => updateTraveler(index, "name", e.target.value)}
                  required
                  maxLength={100}
                />
              </label>
              <div className="w-form-row">
                <label className="ds-field">
                  <span>
                    Move-in <small>(if different)</small>
                  </span>
                  <input
                    className="ds-input"
                    type="date"
                    value={t.moveIn}
                    onChange={(e) => updateTraveler(index, "moveIn", e.target.value)}
                  />
                </label>
                <label className="ds-field">
                  <span>
                    Move-out <small>(if different)</small>
                  </span>
                  <input
                    className="ds-input"
                    type="date"
                    value={t.moveOut}
                    onChange={(e) => updateTraveler(index, "moveOut", e.target.value)}
                  />
                </label>
              </div>
              <label className="ds-field">
                <span>
                  Workplace <small>(if different)</small>
                </span>
                <input
                  className="ds-input"
                  value={t.workplace}
                  onChange={(e) => updateTraveler(index, "workplace", e.target.value)}
                  maxLength={200}
                />
              </label>
            </div>
          ))}
          <button
            type="button"
            className="w-outline-button"
            disabled={travelers.length >= 10}
            onClick={() => {
              setTravelers((current) => [...current, EMPTY_TRAVELER]);
              setPreview(null);
            }}
          >
            Add traveler
          </button>
        </fieldset>
      )}

      <fieldset className="w-form-fieldset">
        <legend>Housing requirements</legend>
        <div className="w-form-row">
          <label className="ds-field">
            <span>Maximum monthly rent ($)</span>
            <input
              className="ds-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000000}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              required
            />
          </label>
          <label className="ds-field">
            <span>Minimum bedrooms</span>
            <input
              className="ds-input"
              type="number"
              min={0}
              max={30}
              value={bedrooms}
              onChange={(e) => setBedrooms(e.target.value)}
              required
            />
          </label>
          <label className="ds-field">
            <span>Occupants per rental</span>
            <input
              className="ds-input"
              type="number"
              min={1}
              max={30}
              value={occupants}
              onChange={(e) => setOccupants(e.target.value)}
              required
            />
          </label>
          <label className="ds-field">
            <span>Property type</span>
            <select className="ds-input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Any type</option>
              {PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {propertyTypeLabel(t)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="w-check-grid">
          <Check checked={pets} onChange={setPets}>
            Traveling with pets
          </Check>
          <Check checked={utilities} onChange={setUtilities}>
            Utilities included
          </Check>
          <Check checked={parking} onChange={setParking}>
            Parking included
          </Check>
        </div>
      </fieldset>

      <fieldset className="w-form-fieldset">
        <legend>Required amenities</legend>
        <div className="w-check-grid">
          {AMENITIES.filter((a) => !SEPARATE_AMENITIES.includes(a)).map((a) => (
            <Check
              key={a}
              checked={amenities.includes(a)}
              onChange={(checked) =>
                setAmenities((current) => (checked ? [...current, a] : current.filter((v) => v !== a)))
              }
            >
              {amenityLabel(a)}
            </Check>
          ))}
        </div>
      </fieldset>

      <fieldset className="w-form-fieldset">
        <legend>About you</legend>
        <label className="ds-field">
          <span>Introduce yourself and describe your needs</span>
          <textarea
            className="ds-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={5}
            aria-describedby="description-hint"
          />
          <span id="description-hint" className="w-form-hint">
            {allowUnmatched
              ? "Owners in your selected areas with compatible dates may receive your request even if their rent or other listed terms differ. Alternative offers arrive as messages; your phone number is only shared with exact matches, and only if you choose phone contact."
              : "Only owners with matching properties receive your request."}
          </span>
        </label>
        <Check checked={allowUnmatched} onChange={setAllowUnmatched}>
          Allow alternative offers from owners whose rent or requirements differ. Dates must still be compatible.
          Close this request to stop further sharing.
        </Check>
      </fieldset>

      <fieldset className="w-form-fieldset">
        <legend>How may matching owners contact you?</legend>
        <label className="w-check">
          <input
            type="radio"
            name="contact"
            checked={contact === "platform"}
            onChange={() => setContact("platform")}
          />
          <span>Messages on Getaway only</span>
        </label>
        <label className="w-check">
          <input
            type="radio"
            name="contact"
            checked={contact === "phone"}
            disabled={!user?.phoneVerified}
            onChange={() => setContact("phone")}
          />
          <span>
            Share my confirmed phone number
            {user?.phoneVerificationMode === "test" ? " (test account)" : ""}
          </span>
        </label>
        {!user?.phoneVerified && (
          <p className="w-form-hint">
            To share your phone number, confirm it in <Link href="/dashboard/profile">your profile</Link>.
          </p>
        )}
      </fieldset>

      <div className="w-housing-preview-controls">
        {kind === "agency" && (
          <label className="ds-field">
            <span>Preview matches for</span>
            <select
              className="ds-input"
              value={previewIndex}
              onChange={(e) => {
                setPreviewIndex(Number(e.target.value));
                setPreview(null);
              }}
            >
              {travelers.map((t, i) => (
                <option key={i} value={i}>
                  {t.name || `Traveler ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className="w-outline-button" onClick={showPreview}>
          Preview matching properties
        </button>
      </div>
      {preview && <MatchPreview key={JSON.stringify(preview)} criteria={preview} />}

      <Check required>
        I agree to the <Link href="/terms">Terms of Service</Link> and to sharing this request{" "}
        {allowUnmatched
          ? "with eligible owners in the selected areas, including alternative offers as selected above."
          : "with matching property owners."}
      </Check>
      {error && (
        <p id="request-error" className="w-form-error" role="alert">
          {error}
        </p>
      )}
      <button className="w-black-button" type="submit" disabled={busy || !user}>
        {busy ? "Submitting…" : kind === "agency" ? "Submit traveler requests" : "Submit housing request"}
      </button>
    </form>
  );
}
