"use client";

import { useId, useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { TAG_GROUPS, TAGS, tagLabel } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

/**
 * Controlled-vocabulary tag picker for listings. Chips toggle in place,
 * grouped by TAG_GROUPS, with a search box that also matches synonyms.
 */
export function TagPicker({
  value,
  onChange,
  max = 16,
  className,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  max?: number;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const atMax = value.length >= max;
  const q = query.trim().toLowerCase();

  const groups = useMemo(
    () =>
      TAG_GROUPS.map((g) => ({
        ...g,
        tags: TAGS.filter((t) => t.group === g.id && (!q || t.label.toLowerCase().includes(q) || t.synonyms.some((s) => s.includes(q)))),
      })).filter((g) => g.tags.length > 0),
    [q]
  );

  const toggle = (id: string) => {
    if (value.includes(id)) onChange(value.filter((t) => t !== id));
    else if (!atMax) onChange([...value, id]);
  };

  return (
    <div className={cn("space-y-5", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative sm:w-72">
          <label htmlFor={searchId} className="sr-only">
            Search tags
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            id={searchId}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tags, e.g. ski, nurse, patio"
            className="h-11 pl-9"
          />
        </div>
        <p className={cn("text-sm tabular-nums", atMax ? "font-medium text-foreground" : "text-muted-foreground")} aria-live="polite">
          {value.length} of {max} selected{atMax ? " (maximum reached)" : ""}
        </p>
      </div>

      {value.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Selected</p>
          <ul className="flex flex-wrap gap-2">
            {value.map((id, i) => (
              <li key={id} className="chip-in" style={{ ["--i" as string]: i }}>
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  className="press inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  aria-label={`Remove ${tagLabel(id)}`}
                >
                  {tagLabel(id)}
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {groups.length === 0 && <p className="text-sm text-muted-foreground">No tags match &ldquo;{query}&rdquo;.</p>}

      {groups.map((group) => (
        <fieldset key={group.id}>
          <legend className="text-sm font-semibold text-foreground">{group.label}</legend>
          <p className="mb-2 text-xs text-muted-foreground">{group.description}</p>
          <div className="flex flex-wrap gap-2">
            {group.tags.map((tag, i) => {
              const on = value.includes(tag.id);
              const disabled = !on && atMax;
              return (
                <button
                  key={tag.id}
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => toggle(tag.id)}
                  style={{ ["--i" as string]: Math.min(i, 12) }}
                  className={cn(
                    "chip-in press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-sm transition-colors duration-fast",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    on
                      ? "border-primary bg-primary/10 font-medium text-primary"
                      : "border-border bg-background text-foreground hover:border-primary/40 hover:bg-accent",
                    disabled && "cursor-not-allowed opacity-40 hover:border-border hover:bg-background"
                  )}
                >
                  {on && <Check className="h-3.5 w-3.5" aria-hidden />}
                  {tag.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export default TagPicker;
