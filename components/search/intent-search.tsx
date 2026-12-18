"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin, Search, Sparkles, Tag as TagIcon } from "lucide-react";
import { intentChips, parseIntent, removeChip, type IntentChip, type SearchIntent } from "@/lib/intent";
import { TOP_CITIES } from "@/lib/cities";
import { TAGS, TAG_GROUPS } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";
import { IntentChips } from "./intent-chips";
import { paramsFromSearchState } from "./search-params";

export const EXAMPLE_QUERIES = [
  "Rustic winter cabin in Arizona, pet friendly, under $2k",
  "2 bed near hospitals in Nashville for 3 months",
  "Modern loft in Chicago with fast wifi and parking",
  "Beach condo in San Diego, utilities included",
  "Quiet studio in Boston for a travel nurse",
  "Family house in Denver with a yard, under $4k",
];

type Suggestion =
  | { kind: "city"; id: string; label: string; detail: string; insert: string }
  | { kind: "tag"; id: string; label: string; detail: string; insert: string };

const GROUP_LABEL = Object.fromEntries(TAG_GROUPS.map((g) => [g.id, g.label]));

/** The fragment being typed: text after the last comma or connector word. */
function currentFragment(value: string): { start: number; fragment: string } {
  const lower = value.toLowerCase();
  let start = 0;
  for (const sep of [",", " in ", " near ", " with ", " and ", " for "]) {
    const i = lower.lastIndexOf(sep);
    if (i >= 0 && i + sep.length > start) start = i + sep.length;
  }
  const fragment = value.slice(start).trimStart();
  return { start: value.length - fragment.length, fragment };
}

export function buildSuggestions(value: string, limit = 7): { suggestions: Suggestion[]; start: number } {
  const { start, fragment } = currentFragment(value);
  const words = fragment.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { suggestions: [], start };
  // Try the whole fragment, then the trailing word(s).
  const candidates = [words.join(" "), words.slice(-2).join(" "), words[words.length - 1]].filter(
    (c, i, arr) => c.length >= 2 && arr.indexOf(c) === i
  );
  const out: Suggestion[] = [];
  let usedFragment = "";
  for (const c of candidates) {
    const cities = TOP_CITIES.filter(
      (city) => city.name.toLowerCase().startsWith(c) || (c.length >= 3 && city.state.toLowerCase().startsWith(c))
    )
      .sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)))
      .slice(0, 4);
    const tags = TAGS.filter(
      (t) => t.label.toLowerCase().startsWith(c) || (c.length >= 3 && t.synonyms.some((s) => s.startsWith(c)))
    ).slice(0, 4);
    if (cities.length || tags.length) {
      usedFragment = c;
      for (const city of cities)
        out.push({
          kind: "city",
          id: `city:${city.name}:${city.stateCode}`,
          label: `${city.name}, ${city.stateCode}`,
          detail: city.state,
          insert: `${city.name}, ${city.stateCode}`,
        });
      for (const t of tags)
        out.push({ kind: "tag", id: `tag:${t.id}`, label: t.label, detail: GROUP_LABEL[t.group] ?? "", insert: t.label.toLowerCase() });
      break;
    }
  }
  if (!usedFragment) return { suggestions: [], start };
  // Replace only the matched trailing words.
  const idx = value.toLowerCase().lastIndexOf(usedFragment);
  return { suggestions: out.slice(0, limit), start: idx >= 0 ? idx : start };
}

function applyRemovals(intent: SearchIntent, removed: ReadonlySet<IntentChip["key"]>): SearchIntent {
  let next = intent;
  for (const key of removed) next = removeChip(next, key);
  return next;
}

export interface IntentSearchProps {
  /** Initial query text (e.g. the current `q` on /search). */
  defaultValue?: string;
  variant?: "hero" | "page";
  /** Custom submit; defaults to navigating to /search with the parsed intent. */
  onSubmit?: (intent: SearchIntent) => void;
  /** Hide the live "we understood" chips (the search page shows its own row). */
  showChips?: boolean;
  autoFocus?: boolean;
  className?: string;
}

/**
 * One big natural-language search input with live intent parsing, rotating
 * example placeholders and a city/tag suggestion combobox (WAI-ARIA 1.2).
 */
export function IntentSearch({
  defaultValue = "",
  variant = "page",
  onSubmit,
  showChips = true,
  autoFocus,
  className,
}: IntentSearchProps) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [removed, setRemoved] = useState<Set<IntentChip["key"]>>(new Set());
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [focused, setFocused] = useState(false);
  const [exampleIdx, setExampleIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const labelId = useId();
  const hero = variant === "hero";

  // Keep in sync when the URL's q changes underneath us (back/forward).
  const [lastDefault, setLastDefault] = useState(defaultValue);
  if (defaultValue !== lastDefault) {
    setLastDefault(defaultValue);
    setValue(defaultValue);
    setRemoved(new Set());
  }

  useEffect(() => {
    if (value || focused) return;
    const t = window.setInterval(() => setExampleIdx((i) => (i + 1) % EXAMPLE_QUERIES.length), 3500);
    return () => window.clearInterval(t);
  }, [value, focused]);

  const parsed = useMemo(() => parseIntent(value), [value]);
  const intent = useMemo(() => applyRemovals(parsed, removed), [parsed, removed]);
  const chips = useMemo(() => intentChips(intent).filter((c) => c.key !== "text"), [intent]);
  const { suggestions, start } = useMemo(() => buildSuggestions(value), [value]);
  const listOpen = open && focused && suggestions.length > 0;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    setOpen(false);
    const finalIntent = applyRemovals(parseIntent(value), removed);
    if (onSubmit) {
      onSubmit(finalIntent);
      return;
    }
    const qs = paramsFromSearchState({ intent: finalIntent }).toString();
    router.push(qs ? `/search?${qs}` : "/search");
  };

  const pick = (s: Suggestion) => {
    const next = `${value.slice(0, start)}${s.insert} `;
    setValue(next);
    setActive(-1);
    setOpen(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      if (!suggestions.length) return;
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      if (!suggestions.length) return;
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      if (listOpen && active >= 0 && suggestions[active]) {
        e.preventDefault();
        pick(suggestions[active]);
      }
    } else if (e.key === "Escape") {
      if (listOpen) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    }
  };

  // Example only, no prefix: a prefix pushed the example out of view on phones.
  const placeholder = `Try "${EXAMPLE_QUERIES[exampleIdx]}"`;

  return (
    <form role="search" onSubmit={submit} className={cn("relative w-full", className)}>
      <label id={labelId} htmlFor={`${listId}-input`} className="sr-only">
        Describe your stay
      </label>
      <div
        className={cn(
          "relative flex items-center gap-2 rounded-xl border bg-card text-card-foreground transition-shadow duration-fast",
          "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
          hero ? "border-transparent p-2 shadow-xl" : "border-border p-1.5 shadow-sm"
        )}
      >
        <Sparkles
          className={cn("ml-2 shrink-0 text-muted-foreground", hero ? "h-5 w-5" : "h-4 w-4")}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={`${listId}-input`}
          type="text"
          role="combobox"
          aria-expanded={listOpen}
          aria-controls={`${listId}-list`}
          aria-autocomplete="list"
          aria-activedescendant={listOpen && active >= 0 ? `${listId}-opt-${active}` : undefined}
          aria-describedby={`${listId}-hint`}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setActive(-1);
            if (!e.target.value) setRemoved(new Set());
          }}
          onFocus={() => {
            setFocused(true);
            setOpen(true);
          }}
          onBlur={() => {
            setFocused(false);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none",
            hero ? "h-12 text-base sm:text-lg" : "h-10 text-[15px]"
          )}
        />
        <button
          type="submit"
          className={cn(
            "press inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary font-medium text-primary-foreground transition-colors duration-fast hover:bg-primary/90",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            hero ? "h-12 min-w-12 px-3 sm:px-5" : "h-10 min-w-11 px-3 sm:px-4"
          )}
          aria-label="Search"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span>
        </button>
      </div>
      <p id={`${listId}-hint`} className="sr-only">
        Type a place, style, budget or need. Use the arrow keys to pick a suggestion.
      </p>

      {listOpen && (
        <ul
          id={`${listId}-list`}
          role="listbox"
          aria-labelledby={labelId}
          className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {suggestions.map((s, i) => (
            <li
              key={s.id}
              id={`${listId}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(s);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm",
                i === active ? "bg-accent text-accent-foreground" : "text-foreground"
              )}
            >
              {s.kind === "city" ? (
                <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              ) : (
                <TagIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <span className="flex-1 truncate font-medium">{s.label}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{s.detail}</span>
            </li>
          ))}
        </ul>
      )}

      {showChips && chips.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <IntentChips
            chips={chips}
            label="We understood"
            tone={hero ? "inverted" : "default"}
            onRemove={(key) => setRemoved((prev) => new Set(prev).add(key))}
          />
          {!onSubmit && (
            <button
              type="submit"
              className={cn(
                "press inline-flex h-8 items-center gap-1 rounded-full px-2 text-xs font-medium underline-offset-4 hover:underline",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                hero ? "text-white" : "text-primary"
              )}
            >
              See results <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </form>
  );
}

export default IntentSearch;
