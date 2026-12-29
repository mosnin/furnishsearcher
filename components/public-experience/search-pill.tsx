"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import {
  MagnifyingGlass,
  MapPin,
  X,
  CaretLeft,
  CaretRight,
  Minus,
  Plus,
} from "@/components/icons";
import { TOP_CITIES } from "@/lib/cities";
import { selectedArea } from "@/lib/destination-areas";
import { foldPlace, US_STATES } from "@/lib/locations";
import {
  buildSearchUrl,
  normalizeSearch,
  parseSearchParams,
  type SearchFilters,
} from "@/lib/search";
import {
  describeIntent,
  hasIntent,
  intentChips,
  intentFilters,
  parseIntent,
  removeChip,
} from "@/lib/intent";
import { DAY } from "@/lib/stays";
import { errorMessage } from "@/lib/errors";
import { useRecentDestination } from "./recent-destination";
import "./search.css";
const iso = (n?: number) =>
  n === undefined ? "" : new Date(n).toISOString().slice(0, 10);
/** What the Where field shows for the applied search: a place, or the request it parses back from. */
function placeLabel(f: SearchFilters) {
  if (f.propertyId) return f.propertyId;
  if (hasIntent(f) || f.state) return describeIntent(f);
  return f.location ?? [f.city, f.state].filter(Boolean).join(", ");
}
/** The Where text as search criteria. Plain places, ZIP codes and property IDs keep the location search. */
export function whereCriteria(
  text: string,
  excluded: readonly string[] = [],
): SearchFilters | null {
  const value = text.trim();
  if (!value || /^fs[ -]?\d+$/i.test(value) || /^\d{5}(-\d{4})?$/.test(value))
    return null;
  const parsed = intentFilters(parseIntent(value));
  if (
    !hasIntent({ ...parsed, text: undefined }) &&
    (!(parsed.city || parsed.state || parsed.location) || parsed.text)
  )
    return null;
  return excluded.reduce((f, key) => removeChip(f, key), parsed);
}
const ideas = [
  {
    place: "Tokyo, Japan", photo: "tokyo",
    detail: "Modern apartments under $2,000",
    request: "A modern apartment in Tokyo under $2,000 a month",
  },
  {
    place: "Lisbon, Portugal", photo: "lisbon",
    detail: "Cozy flats with a balcony",
    request: "A cozy flat in Lisbon with a balcony",
  },
  {
    place: "Cape Town, South Africa", photo: "cape-town",
    detail: "Two bedrooms with ocean views",
    request: "A two-bedroom apartment in Cape Town with ocean views",
  },
  {
    place: "Bali, Indonesia", photo: "bali",
    detail: "Villas with a pool",
    request: "A villa with a pool in Bali",
  },
];

function shortPlace(f: SearchFilters) {
  return selectedArea(f)?.label || f.city || (f.state && describeIntent({ state: f.state }));
}
export function SearchPill() {
  const router = useRouter(),
    pathname = usePathname(),
    params = useSearchParams(),
    query = params.toString(),
    id = useId();
  const recent = useRecentDestination();
  const applied = useMemo(() => {
    if (pathname === "/" && recent) return recent;
    try {
      return parseSearchParams(new URLSearchParams(query));
    } catch {
      return {} as SearchFilters;
    }
  }, [query, pathname, recent]);
  const initialPlace = placeLabel(applied);
  const [place, setPlace] = useState(initialPlace);
  const [excluded, setExcluded] = useState<string[]>([]);
  const criteria = useMemo(() => {
    if (place.trim() !== initialPlace) return whereCriteria(place, excluded);
    return excluded.reduce((f, key) => removeChip(f, key), applied);
  }, [place, excluded, initialPlace, applied]);
  const chips = criteria ? intentChips(criteria) : [];
  const input = useRef<HTMLTextAreaElement>(null);
  function changePlace(value: string) {
    setPlace(value);
    setExcluded([]);
    setError("");
  }
  const [start, setStart] = useState(iso(applied.moveIn)),
    [end, setEnd] = useState(iso(applied.moveOut));
  const [guests, setGuests] = useState(applied.occupants ?? 1),
    [pets, setPets] = useState(applied.petFriendly ?? false),
    [flex, setFlex] = useState(applied.flexibleDays ?? 0);
  const [panel, setPanel] = useState<"where" | "when" | "who" | null>(null),
    [error, setError] = useState("");
  // Expanding only the input keeps the full request visible above its chips.
  useEffect(() => {
    const el = input.current;
    if (!el || panel !== "where") return;
    el.style.height = "auto";
    el.style.height = Math.min(120, el.scrollHeight) + "px";
  }, [place, panel]);
  const anchor = useRef<HTMLDivElement>(null);
  // Explicit changes under Who override any guest count in the sentence.
  const typedGuests =
    place.trim() !== initialPlace ? criteria?.occupants : undefined;
  const typedPets =
    place.trim() !== initialPlace ? criteria?.petFriendly : undefined;
  useEffect(() => {
    if (typedGuests !== undefined) setGuests(typedGuests);
    if (typedPets !== undefined) setPets(typedPets);
  }, [typedGuests, typedPets]);
  useEffect(() => {
    setPlace(placeLabel(applied));
    setExcluded([]);
    setStart(iso(applied.moveIn));
    setEnd(iso(applied.moveOut));
    setGuests(applied.occupants ?? 1);
    setPets(applied.petFriendly ?? false);
    setFlex(applied.flexibleDays ?? 0);
    setPanel(null);
    setError("");
  }, [applied]);
  function search() {
    try {
      // A new request starts a fresh destination search. Only the separate
      // date and guest controls carry over from the previous trip.
      const where = criteria ?? { location: place.trim() || undefined };
      const next = normalizeSearch({
        ...where,
        moveIn: start ? Date.parse(start) : undefined,
        moveOut: end ? Date.parse(end) : undefined,
        occupants: guests,
        petFriendly:
          pets || (criteria?.petFriendly === false ? false : undefined),
        flexibleDays: flex,
      });
      router.push(buildSearchUrl(next));
      setPanel(null);
      setError("");
    } catch (e) {
      setError(errorMessage(e, "Review your dates."));
      setPanel(start || end ? "when" : "where");
    }
  }
  const dates =
    start && end
      ? `${new Date(start + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })} – ${new Date(end + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`
      : "When";
  const phrase = foldPlace(place.replace(/,/g, ""));
  const suggestions = phrase ? TOP_CITIES
    .filter(c => foldPlace(`${c.name} ${c.state} ${c.stateCode}`).includes(phrase))
    .sort((a, b) => Number(foldPlace(b.name).startsWith(phrase)) - Number(foldPlace(a.name).startsWith(phrase))
      || Number(!!b.popular) - Number(!!a.popular))
    .slice(0, 5) : [];
  return (
    <Popover.Root
      open={panel !== null}
      onOpenChange={(open) => {
        if (!open) setPanel(null);
        else if (!panel) setPanel("where");
      }}
    >
      <div
        ref={anchor}
        className="w-search-pill t-resize"
        role="search"
        aria-label="Find a monthly stay"
      >
        {(
          [
            ["where", (criteria && shortPlace(criteria)) || place || "Where"],
            ["when", dates],
            ["who", guests > 1 ? `${guests} guests` : "Who"],
          ] as const
        ).map(([key, label]) => (
          <Popover.Trigger
            key={key}
            id={`${id}-${key}`}
            onClick={() => setPanel(key)}
            className="w-search-segment"
            data-selected={panel === key}
            aria-label={
              key === "where"
                ? "Choose destination"
                : key === "when"
                  ? "Choose stay dates"
                  : "Choose guests"
            }
          >
            {key === "where" && <MagnifyingGlass size={19} />}
            <span className="t-text-swap" key={label}>
              {label}
            </span>
          </Popover.Trigger>
        ))}
        <button type="button" className="w-search-submit" onClick={search}>
          Search
        </button>
      </div>
      <Popover.Portal>
        <Popover.Positioner
          anchor={anchor}
          side="bottom"
          align="center"
          sideOffset={10}
          collisionPadding={16}
          className="w-search-positioner"
        >
          <Popover.Popup
            className="furnish-ui w-search-popover t-resize"
            data-panel={panel}
          >
            <Popover.Close
              className="w-icon-button w-search-close"
              aria-label="Close search panel"
            >
              <X size={18} />
            </Popover.Close>
            {panel === "where" ? (
              <>
                <label className="w-destination-input">
                  <span className="sr-only">Search locations</span>
                  <textarea
                    rows={1}
                    ref={input}
                    autoFocus
                    value={place}
                    enterKeyHint="search"
                    autoComplete="off"
                    maxLength={300}
                    onChange={(e) => changePlace(e.target.value)}
                    placeholder="Search a place or describe your stay"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        search();
                      }
                    }}
                  />
                </label>
                {place.trim() && (
                  <button
                    type="button"
                    aria-label="Clear destination"
                    className="w-icon-button getaway-clear-place"
                    onClick={() => {
                      changePlace("");
                      input.current?.focus();
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
                {chips.length > 0 && (
                  <div className="w-intent-preview" aria-live="polite">
                    <div className="w-intent-chips">
                      {chips.map((chip) => (
                        <button
                          type="button"
                          key={chip.key}
                          className="w-intent-chip"
                          aria-label={`Remove ${chip.label}`}
                          onClick={() => {
                            if (chip.key === "petFriendly") setPets(false);
                            setExcluded((keys) => [...keys, chip.key]);
                          }}
                        >
                          <span>{chip.label}</span>
                          <X size={13} aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {!place.trim() ? (
                  <div className="w-destinations getaway-suggestions">
                    <div className="getaway-quick-places">
                      {["London", "Sydney", "Paris", "Miami"].map(
                        (city) => (
                          <button
                            type="button"
                            key={city}
                            onClick={() => changePlace(city)}
                          >
                            {city}
                          </button>
                        ),
                      )}
                    </div>
                    <p>Try a search</p>
                    {ideas.map((idea) => (
                      <button
                        type="button"
                        key={idea.photo}
                        onClick={() => changePlace(idea.request)}
                      >
                        <img
                          src={`/destinations/${idea.photo}.jpg`}
                          width={44}
                          height={44}
                          alt=""
                        />
                        <span>
                          <strong>{idea.place}</strong>
                          <small>{idea.detail}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    {suggestions.length > 0 && (
                      <div className="w-destinations getaway-matches">
                        {suggestions.map((c) => (
                          <button
                            key={`${c.name}-${c.stateCode}`}
                            onClick={() => {
                              changePlace(`${c.name}, ${c.stateCode}`);
                              setPanel("when");
                            }}
                          >
                            <span className="w-location-icon">
                              <MapPin size={22} />
                            </span>
                            <span>
                              <strong>{c.name}</strong>
                              <small>
                                {c.name}, {c.state}{US_STATES[c.stateCode] ? ", USA" : ""}
                              </small>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {error && (
                      <p role="alert" className="w-search-error">
                        {error}
                      </p>
                    )}
                    <div className="getaway-search-actions">
                      <button
                        type="button"
                        className="w-text-button"
                        onClick={() => setPanel("when")}
                      >
                        {start ? "Edit dates" : "Add dates"}
                      </button>
                      <button
                        type="button"
                        className="w-black-button"
                        onClick={search}
                      >
                        Show homes
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : panel === "when" ? (
              <>
                <div className="w-date-toolbar">
                  <div className="w-segmented">
                    <button
                      aria-pressed={flex === 0}
                      onClick={() => setFlex(0)}
                    >
                      Dates
                    </button>
                    <button aria-pressed={flex > 0} onClick={() => setFlex(7)}>
                      Flexible
                    </button>
                  </div>
                  <button
                    className="w-text-button"
                    disabled={!start && !end}
                    onClick={() => {
                      setStart("");
                      setEnd("");
                      setError("");
                    }}
                  >
                    Clear dates
                  </button>
                </div>
                <DateRangeCalendar
                  start={start}
                  end={end}
                  onChange={(a, b) => {
                    setStart(a);
                    setEnd(b);
                    setError("");
                  }}
                />
                <div className="w-date-flex">
                  {[0, 7, 14, 30].map((n) => (
                    <button
                      key={n}
                      aria-pressed={flex === n}
                      onClick={() => setFlex(n)}
                    >
                      {n ? `±${n} days` : "Exact dates"}
                    </button>
                  ))}
                </div>
                <div className="w-date-foot">
                  <span>
                    {start && end
                      ? `${Math.round((Date.parse(end) - Date.parse(start)) / DAY)} days selected`
                      : "Choose a stay of 30 days or more."}
                  </span>
                  <button
                    className="w-black-button"
                    onClick={() => setPanel("who")}
                  >
                    Continue
                  </button>
                </div>
                {error && (
                  <p
                    role="alert"
                    className="w-search-error t-error-shake is-shaking"
                  >
                    {error}
                  </p>
                )}
              </>
            ) : (
              <div className="w-guests">
                <h2>Who’s coming?</h2>
                <div className="w-counter-row">
                  <span>
                    <strong>Guests</strong>
                    <small>People staying at the property</small>
                  </span>
                  <div>
                    <button
                      aria-label="Remove guest"
                      disabled={guests <= 1}
                      onClick={() => setGuests((n) => n - 1)}
                    >
                      <Minus size={17} />
                    </button>
                    <span key={guests} className="w-count t-number-pop">
                      {guests}
                    </span>
                    <button
                      aria-label="Add guest"
                      disabled={guests >= 30}
                      onClick={() => setGuests((n) => n + 1)}
                    >
                      <Plus size={17} />
                    </button>
                  </div>
                </div>
                <label className="w-pet-choice">
                  <span>Traveling with pets</span>
                  <input
                    type="checkbox"
                    checked={pets}
                    onChange={(e) => setPets(e.target.checked)}
                  />
                </label>
                <button className="w-black-button" onClick={search}>
                  Search properties
                </button>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
export function DateRangeCalendar({
  start,
  end,
  onChange,
}: {
  start: string;
  end: string;
  onChange: (a: string, b: string) => void;
}) {
  const now = new Date(),
    today = new Date(
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    ).getTime();
  const [month, setMonth] = useState(
    () =>
      new Date(start ? start + "T12:00:00Z" : today).getUTCFullYear() * 12 +
      new Date(start ? start + "T12:00:00Z" : today).getUTCMonth(),
  );
  const minimumMonth =
    new Date(today).getUTCFullYear() * 12 + new Date(today).getUTCMonth();
  function choose(value: string) {
    if (!start || end || value <= start) onChange(value, "");
    else onChange(start, value);
  }
  return (
    <div className="w-calendars">
      <button
        className="w-icon-button w-month-prev"
        aria-label="Previous month"
        disabled={month <= minimumMonth}
        onClick={() => setMonth((m) => m - 1)}
      >
        <CaretLeft size={19} />
      </button>
      <button
        className="w-icon-button w-month-next"
        aria-label="Next month"
        onClick={() => setMonth((m) => m + 1)}
      >
        <CaretRight size={19} />
      </button>
      {[month, month + 1].map((value, idx) => {
        const year = Math.floor(value / 12),
          m = value % 12,
          first = Date.UTC(year, m, 1),
          offset = new Date(first).getUTCDay(),
          count = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
        return (
          <section
            key={value}
            className="w-calendar"
            data-second={idx === 1}
            aria-label={new Date(first).toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          >
            <h3>
              {new Date(first).toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </h3>
            <div className="w-weekdays" aria-hidden="true">
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="w-calendar-days">
              {Array.from({ length: offset }, (_, i) => (
                <span key={`blank-${i}`} />
              ))}
              {Array.from({ length: count }, (_, i) => {
                const n = Date.UTC(year, m, i + 1),
                  day = iso(n),
                  selected = day === start || day === end,
                  between = !!start && !!end && day > start && day < end;
                return (
                  <button
                    type="button"
                    key={day}
                    disabled={n < today}
                    aria-label={new Date(n).toLocaleDateString("en-US", {
                      dateStyle: "full",
                      timeZone: "UTC",
                    })}
                    aria-pressed={selected}
                    data-between={between}
                    data-start={day === start}
                    data-end={day === end}
                    onClick={() => choose(day)}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
