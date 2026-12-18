"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useAction } from "convex/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Popover } from "@base-ui/react/popover";
import { Switch } from "@base-ui/react/switch";
import { ArrowLeft, Sparkle, X } from "@phosphor-icons/react";
import { api } from "@/convex/_generated/api";
import {
  normalizeSearch,
  parseSearchParams,
  parseDate,
  buildSearchUrl,
  type SearchFilters,
} from "@/lib/search";
import { searchSummary } from "@/lib/guided-search";
import {
  hasIntent,
  intentChips,
  intentFilters,
  parseIntent,
  removeChip,
} from "@/lib/intent";
import { ListingFilters } from "@/components/listing-filters";
import { LocationSearch } from "@/components/location-search";
import { DateRangeCalendar } from "@/components/public-experience/search-pill";
import { useAuthState } from "@/components/auth/use-account";
import Footer from "@/components/footer";
import { errorMessage } from "@/lib/errors";
const date = (value?: number) =>
  value === undefined ? "" : new Date(value).toISOString().slice(0, 10);
const area = (f: SearchFilters) =>
  f.propertyId ?? f.location ?? [f.city, f.state].filter(Boolean).join(", ");
const shortDate = (value: string) =>
  new Date(value + "T12:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
/** Fields a written request replaces: where to look and what kind of place. */
const PLACE_CLEARED: SearchFilters = {
  location: undefined,
  city: undefined,
  state: undefined,
  propertyId: undefined,
  propertyGroupId: undefined,
  mapBounds: undefined,
  nearLatitude: undefined,
  nearLongitude: undefined,
  radiusMiles: undefined,
  nearLabel: undefined,
  propertyType: undefined,
  propertyTypes: undefined,
  tags: undefined,
  text: undefined,
};
function DateFields({
  moveIn,
  moveOut,
  flexibleDays,
  onDates,
  onFlexibility,
}: {
  moveIn: string;
  moveOut: string;
  flexibleDays: number;
  onDates: (start: string, end: string) => void;
  onFlexibility: (days: number) => void;
}) {
  return (
    <Popover.Root>
      <div className="w-date-fields">
        {(
          [
            ["Move-in", moveIn],
            ["Move-out", moveOut],
          ] as const
        ).map(([label, value]) => (
          <Popover.Trigger
            key={label}
            className="w-date-button"
            data-empty={!value}
            aria-label={`${label}: ${value ? shortDate(value) : "not set"}`}
          >
            <small>{label}</small>
            <span>{value ? shortDate(value) : "Add date"}</span>
          </Popover.Trigger>
        ))}
      </div>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          className="w-search-positioner"
        >
          <Popover.Popup className="furnish-ui w-search-popover w-guided-dates">
            <DateRangeCalendar start={moveIn} end={moveOut} onChange={onDates} />
            <div className="w-date-flex" role="group" aria-label="Date flexibility">
              {[0, 7, 14, 30].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={flexibleDays === n}
                  onClick={() => onFlexibility(n)}
                >
                  {n ? `±${n} days` : "Exact dates"}
                </button>
              ))}
            </div>
            <div className="w-date-foot">
              <span>
                {moveIn && moveOut
                  ? `${shortDate(moveIn)} to ${shortDate(moveOut)}`
                  : "Choose a stay of 30 days or more."}
              </span>
              <span>
                <button
                  type="button"
                  className="w-text-button"
                  disabled={!moveIn && !moveOut}
                  onClick={() => onDates("", "")}
                >
                  Clear
                </button>{" "}
                <Popover.Close className="w-black-button">Done</Popover.Close>
              </span>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
function AccountSearch() {
  const { isSignedIn, isLoaded: authLoaded } = useAuthState();
  const params = useSearchParams(),
    router = useRouter();
  const [initial] = useState(() => {
    try {
      return parseSearchParams(params);
    } catch {
      return {} as SearchFilters;
    }
  });
  const [draft, setDraft] = useState(initial),
    [location, setLocation] = useState(area(initial));
  const [moveIn, setMoveIn] = useState(date(initial.moveIn)),
    [moveOut, setMoveOut] = useState(date(initial.moveOut));
  const [description, setDescription] = useState(""),
    [excluded, setExcluded] = useState<string[]>([]),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [unapplied, setUnapplied] = useState<string[]>([]),
    [acknowledged, setAcknowledged] = useState(false),
    [interpreted, setInterpreted] = useState(false),
    [changed, setChanged] = useState(false);
  const [availability, setAvailability] = useState<{
    available: boolean;
    reason: string;
  } | null>(null);
  const interpret = useAction(api.guidedSearch.interpret),
    probe = useAction(api.guidedSearch.availability);
  const run = useRef(0),
    clientId = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    void probe({})
      .then((value) => {
        if (active) setAvailability(value);
      })
      .catch(() => {
        if (active)
          setAvailability({ available: false, reason: "provider_unavailable" });
      });
    return () => {
      active = false;
      run.current++;
    };
  }, [probe]);
  /** The written request read without AI: instant, private and always available. */
  const reading = useMemo(() => {
    const text = description.trim().slice(0, 300);
    if (!text) return null;
    const parsed = excluded.reduce(
      (f, key) => removeChip(f, key),
      intentFilters(parseIntent(text)),
    );
    return hasIntent(parsed) ? parsed : null;
  }, [description, excluded]);
  const readingChips = reading ? intentChips(reading) : [];
  function load(filters: SearchFilters) {
    setDraft(filters);
    setLocation(area(filters));
    setMoveIn(date(filters.moveIn));
    setMoveOut(date(filters.moveOut));
  }
  function edited() {
    let filters = { ...draft };
    if (location !== area(draft))
      filters = {
        ...filters,
        location: location.trim() || undefined,
        city: undefined,
        state: undefined,
        propertyId: undefined,
        propertyGroupId: undefined,
        mapBounds: undefined,
        nearLatitude: undefined,
        nearLongitude: undefined,
        radiusMiles: undefined,
        nearLabel: undefined,
      };
    filters.moveIn = moveIn ? parseDate(moveIn) : undefined;
    filters.moveOut = moveOut ? parseDate(moveOut) : undefined;
    if (!moveIn && !moveOut) filters.flexibleDays = undefined;
    return normalizeSearch(filters);
  }
  let summary: string[] = [],
    reviewError = "";
  try {
    summary = searchSummary(edited());
  } catch (e) {
    reviewError = errorMessage(e, "Review your filters.");
  }
  function applyReading() {
    if (!reading) return;
    // A request that names no place keeps the place already chosen.
    const places =
      reading.city || reading.state || reading.location
        ? PLACE_CLEARED
        : {
            propertyType: undefined,
            propertyTypes: undefined,
            tags: undefined,
            text: undefined,
          };
    try {
      load(normalizeSearch({ ...draft, ...places, ...reading }));
      setError("");
    } catch (e) {
      setError(errorMessage(e, "Could not use this request."));
    }
  }
  async function submit() {
    const current = ++run.current;
    setBusy(true);
    setError("");
    try {
      clientId.current ??= crypto.randomUUID();
      const result = await interpret({
        description,
        base: edited(),
        consent,
        unapplied,
        clientId: clientId.current,
        requestId: crypto.randomUUID(),
      });
      if (current !== run.current) return;
      load(result.filters);
      setUnapplied(result.unapplied);
      setAcknowledged(false);
      setInterpreted(true);
      setChanged(false);
    } catch (e) {
      if (current === run.current)
        setError(errorMessage(e, "Could not interpret this description."));
    } finally {
      if (current === run.current) setBusy(false);
    }
  }
  const aiReady = !!isSignedIn && !!availability?.available;
  return (
    <main className="w-guided">
      <header className="w-guided-head">
        <div>
          <h1>Describe your ideal stay</h1>
          <p>
            Tell us what you need in your own words. We turn it into search
            filters you can check and change before you see any listings.
          </p>
        </div>
        <Link href={buildSearchUrl(initial)} className="w-back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          Standard search
        </Link>
      </header>
      <section className="w-guided-section" aria-labelledby="request-heading">
        <h2 id="request-heading">Your request</h2>
        <p>
          For example, a rustic winter cabin in Arizona under $2,500 with
          parking. Leave out contact, financial or medical details.
        </p>
        <form
          className="w-guided-request"
          onSubmit={(e) => {
            e.preventDefault();
            if (aiReady && consent) void submit();
            else applyReading();
          }}
        >
          <label className="w-field">
            What are you looking for?
            <textarea
              id="stay-description"
              maxLength={2000}
              value={description}
              disabled={busy}
              onChange={(e) => {
                setDescription(e.target.value);
                setExcluded([]);
                if (interpreted) setChanged(true);
              }}
              placeholder="A quiet two-bedroom near the hospital in Phoenix, pets allowed, from May for three months"
            />
          </label>
          {reading && (
            <div className="w-intent-preview" aria-live="polite">
              <p>We read this as</p>
              <div className="w-intent-chips">
                {readingChips.map((chip) => (
                  <button
                    type="button"
                    key={chip.key}
                    className="w-intent-chip"
                    aria-label={`Remove ${chip.label}`}
                    onClick={() => setExcluded((keys) => [...keys, chip.key])}
                  >
                    <span>{chip.label}</span>
                    <X size={13} weight="bold" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="w-outline-pill"
                disabled={busy}
                onClick={applyReading}
              >
                Use these filters
              </button>
            </div>
          )}
          <div className="w-guided-ai">
            <h3>
              <Sparkle size={16} aria-hidden="true" /> Read it with AI
            </h3>
            <p>
              AI can pick up dates, stay length and details the quick reading
              misses. It can also misunderstand you, so every filter stays
              editable below.
            </p>
            {authLoaded && !isSignedIn ? (
              <p role="status">
                AI reading is for signed-in accounts.{" "}
                <Link href="/sign-in?redirect=%2Fsearch%2Fguided">Log in</Link>{" "}
                to use it. The filters below work without an account.
              </p>
            ) : availability === null ? (
              <p role="status">Checking AI availability…</p>
            ) : !availability.available ? (
              <p role="status">
                AI reading is not available right now. The quick reading and
                the filters below still work.
              </p>
            ) : (
              <>
                <label className="w-switch-row">
                  <span>
                    Send my request and current filters to our AI providers
                    <small>Standard search never uses AI.</small>
                  </span>
                  <Switch.Root
                    className="w-switch"
                    checked={consent}
                    disabled={busy}
                    onCheckedChange={setConsent}
                  >
                    <Switch.Thumb className="w-switch-thumb" />
                  </Switch.Root>
                </label>
                <div className="w-inline-actions">
                  <button
                    type="submit"
                    className="w-black-button"
                    disabled={
                      busy || !consent || description.trim().length < 10
                    }
                  >
                    {busy
                      ? "Reading your request…"
                      : interpreted
                        ? "Read it again"
                        : "Read with AI"}
                  </button>
                </div>
              </>
            )}
          </div>
          {error && (
            <p role="alert" className="w-status" data-tone="error">
              {error}
            </p>
          )}
          {changed && (
            <p role="status" className="w-status" data-tone="caution">
              Your request changed. Read it again to update the filters, or
              adjust them yourself below.
            </p>
          )}
        </form>
      </section>
      <section className="w-guided-section" aria-labelledby="review-heading">
        <h2 id="review-heading">
          {interpreted ? "Review your search" : "Your search filters"}
        </h2>
        <p>Only these filters decide which listings you see.</p>
        {summary.length ? (
          <ul aria-label="Applied search filters" className="w-intent-chips">
            {summary.map((text, i) => (
              <li className="w-summary-chip" key={`${i}:${text}`}>
                {text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="w-field-note">
            Any location, any dates and any monthly budget.
          </p>
        )}
        {unapplied.length > 0 && (
          <div className="w-guided-notes">
            <h3>Not applied yet</h3>
            <ul>
              {unapplied.map((note, i) => (
                <li key={i}>{note}</li>
              ))}
            </ul>
            <p>
              Set what you can with the filters below. Listings are not checked
              against the rest.
            </p>
            <label className="w-switch-row">
              <span>Search with only the filters shown</span>
              <Switch.Root
                className="w-switch"
                checked={acknowledged}
                onCheckedChange={setAcknowledged}
              >
                <Switch.Thumb className="w-switch-thumb" />
              </Switch.Root>
            </label>
          </div>
        )}
        <fieldset disabled={busy} className="w-guided-fields">
          <label className="w-field">
            City, state or property ID
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={200}
              placeholder="Anywhere"
            />
          </label>
          <DateFields
            moveIn={moveIn}
            moveOut={moveOut}
            flexibleDays={draft.flexibleDays ?? 0}
            onDates={(start, end) => {
              setMoveIn(start);
              setMoveOut(end);
            }}
            onFlexibility={(days) =>
              setDraft({ ...draft, flexibleDays: days || undefined })
            }
          />
          <LocationSearch
            filters={draft}
            onChange={(next) => {
              setDraft(next);
              setLocation(area(next));
            }}
          />
          <ListingFilters filters={draft} onFilterChange={setDraft} />
        </fieldset>
        <div className="w-guided-submit">
          <p role={reviewError ? "alert" : undefined}>
            {reviewError ||
              (summary.length
                ? `${summary.length} ${summary.length === 1 ? "filter" : "filters"} set`
                : "No filters set")}
          </p>
          <span className="w-inline-actions">
            <button
              type="button"
              className="w-text-button"
              disabled={busy}
              onClick={() => {
                run.current++;
                setDescription("");
                setExcluded([]);
                load({});
                setUnapplied([]);
                setAcknowledged(false);
                setInterpreted(false);
                setChanged(false);
                setError("");
              }}
            >
              Start over
            </button>
            <button
              type="button"
              className="w-black-button"
              disabled={
                busy ||
                !!reviewError ||
                changed ||
                (unapplied.length > 0 && !acknowledged)
              }
              onClick={() => {
                try {
                  router.push(buildSearchUrl(edited()));
                } catch (e) {
                  setError(errorMessage(e, "Check your filters."));
                }
              }}
            >
              {interpreted ? "See my matches" : "Search with these filters"}
            </button>
          </span>
        </div>
      </section>
    </main>
  );
}
function GuidedSearch() {
  const { authUserId: userId } = useAuthState();
  const params = useSearchParams();
  return (
    <AccountSearch key={`${userId ?? "anonymous"}:${params.toString()}`} />
  );
}
export default function GuidedSearchPage() {
  return (
    <>
      <Suspense
        fallback={
          <main className="w-guided" role="status">
            Loading guided search…
          </main>
        }
      >
        <GuidedSearch />
      </Suspense>
      <Footer />
    </>
  );
}
