"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronDown, SlidersHorizontal, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SearchIntent } from "@/lib/intent";
import { PROPERTY_TYPES, TAG_GROUPS, tagsInGroup, type PropertyType } from "@/lib/taxonomy";
import { cn, formatPrice } from "@/lib/utils";

export interface SearchFacets {
  tags: { id: string; count: number }[];
  propertyTypes: { type: string; count: number }[];
}

export interface ListingFiltersProps {
  intent: SearchIntent;
  facets?: SearchFacets | null;
  onChange: (patch: Partial<SearchIntent>) => void;
  onReset: () => void;
  /** Result count for the sheet's "Show N homes" button. */
  total?: number;
  approximate?: boolean;
  className?: string;
}

const PRICE_PRESETS: { value: string; label: string; min?: number; max?: number }[] = [
  { value: "any", label: "Any price" },
  { value: "-1500", label: "Under $1,500", max: 1500 },
  { value: "-2000", label: "Under $2,000", max: 2000 },
  { value: "-2500", label: "Under $2,500", max: 2500 },
  { value: "-3000", label: "Under $3,000", max: 3000 },
  { value: "-4000", label: "Under $4,000", max: 4000 },
  { value: "4000-", label: "$4,000 and up", min: 4000 },
  { value: "5000-", label: "$5,000 and up", min: 5000 },
];

const ROOM_OPTIONS = [
  { value: "any", label: "Any" },
  { value: "0", label: "Studio+" },
  { value: "1", label: "1+" },
  { value: "2", label: "2+" },
  { value: "3", label: "3+" },
  { value: "4", label: "4+" },
];
const BATH_OPTIONS = [
  { value: "any", label: "Any" },
  { value: "1", label: "1+" },
  { value: "1.5", label: "1.5+" },
  { value: "2", label: "2+" },
  { value: "3", label: "3+" },
];
const STAY_OPTIONS = [
  { value: "any", label: "Any length" },
  ...[1, 2, 3, 4, 6, 9, 12].map((n) => ({ value: String(n), label: `${n} month${n === 1 ? "" : "s"}` })),
];

const priceValue = (i: SearchIntent) =>
  i.minPrice === undefined && i.maxPrice === undefined ? "any" : `${i.minPrice ?? ""}-${i.maxPrice ?? ""}`;

const priceLabel = (i: SearchIntent) => {
  const preset = PRICE_PRESETS.find((p) => p.value === priceValue(i));
  if (preset) return preset.label;
  if (i.minPrice !== undefined && i.maxPrice !== undefined) return `${formatPrice(i.minPrice)}–${formatPrice(i.maxPrice)}`;
  if (i.maxPrice !== undefined) return `Under ${formatPrice(i.maxPrice)}`;
  return `${formatPrice(i.minPrice ?? 0)} and up`;
};

export function activeFilterCount(i: SearchIntent): number {
  return (
    Number(i.minPrice !== undefined || i.maxPrice !== undefined) +
    Number(i.bedrooms !== undefined) +
    Number(i.bathrooms !== undefined) +
    Number(Boolean(i.propertyType)) +
    Number(Boolean(i.petFriendly)) +
    Number(Boolean(i.utilitiesIncluded)) +
    Number(Boolean(i.parkingIncluded)) +
    Number(i.stayMonths !== undefined) +
    i.tags.length
  );
}

function ToggleChip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-active={pressed}
      onClick={onClick}
      className={cn(
        "pop press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors duration-fast",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        pressed
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-secondary"
      )}
    >
      {pressed && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-foreground">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "press h-10 min-w-12 rounded-lg border px-3 text-sm font-medium transition-colors duration-fast",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value === o.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-secondary"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const numOrUndef = (v: string) => (v === "any" || v === "" ? undefined : Number(v));
const parseMoney = (v: string) => {
  const digits = v.replace(/[^\d]/g, "");
  return digits ? Number(digits) : undefined;
};

function TagsMenu({ intent, facets, onChange }: Pick<ListingFiltersProps, "intent" | "facets" | "onChange">) {
  const counts = new Map((facets?.tags ?? []).map((t) => [t.id, t.count]));
  const n = intent.tags.length;
  const toggle = (id: string) =>
    onChange({ tags: intent.tags.includes(id) ? intent.tags.filter((t) => t !== id) : [...intent.tags, id] });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="press h-9 shrink-0 gap-1.5 rounded-full px-3.5">
          <Tags className="h-3.5 w-3.5" aria-hidden="true" />
          Tags{n > 0 && <span className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">{n}</span>}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-[min(70vh,28rem)] w-72 overflow-y-auto">
        {TAG_GROUPS.map((g, gi) => (
          <div key={g.id}>
            {gi > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs text-muted-foreground">{g.label}</DropdownMenuLabel>
            {tagsInGroup(g.id).map((t) => (
              <DropdownMenuCheckboxItem
                key={t.id}
                checked={intent.tags.includes(t.id)}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={() => toggle(t.id)}
                className="min-h-9"
              >
                <span className="flex-1">{t.label}</span>
                {counts.has(t.id) && <span className="ml-2 text-xs tabular-nums text-muted-foreground">{counts.get(t.id)}</span>}
              </DropdownMenuCheckboxItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CompactSelect({
  label,
  value,
  onValueChange,
  options,
  display,
  active,
}: {
  label: string;
  value: string;
  onValueChange: (v: string) => void;
  options: { value: string; label: string }[];
  display?: string;
  active: boolean;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          "press h-9 w-auto shrink-0 gap-1.5 rounded-full px-3.5 text-[13px] font-medium",
          active && "border-primary bg-primary/5 text-primary"
        )}
      >
        <SelectValue>{display}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Search filter bar. Fully controlled by `intent` (which the page derives from
 * the URL); every change is reported through `onChange` as a patch.
 * Desktop shows inline controls; every viewport gets a full "Filters" sheet.
 */
export function ListingFilters({ intent, facets, onChange, onReset, total, approximate, className }: ListingFiltersProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const count = activeFilterCount(intent);
  const pv = priceValue(intent);
  const priceOptions = PRICE_PRESETS.some((p) => p.value === pv) ? PRICE_PRESETS : [...PRICE_PRESETS, { value: pv, label: priceLabel(intent) }];
  const typeCounts = new Map((facets?.propertyTypes ?? []).map((t) => [t.type, t.count]));

  const setPrice = (v: string) => {
    if (v === "any") return onChange({ minPrice: undefined, maxPrice: undefined });
    const [min, max] = v.split("-");
    onChange({ minPrice: min ? Number(min) : undefined, maxPrice: max ? Number(max) : undefined });
  };

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        className="press h-9 shrink-0 gap-1.5 rounded-full px-3.5"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        Filters
        {count > 0 && <span className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">{count}</span>}
      </Button>

      <div className="flex min-w-0 items-center gap-2 overflow-x-auto py-1 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          <CompactSelect label="Price" value={pv} onValueChange={setPrice} options={priceOptions} display={pv === "any" ? "Price" : priceLabel(intent)} active={pv !== "any"} />
          <CompactSelect
            label="Bedrooms"
            value={intent.bedrooms === undefined ? "any" : String(intent.bedrooms)}
            onValueChange={(v) => onChange({ bedrooms: numOrUndef(v) })}
            options={ROOM_OPTIONS}
            display={intent.bedrooms === undefined ? "Beds" : intent.bedrooms === 0 ? "Studio+" : `${intent.bedrooms}+ beds`}
            active={intent.bedrooms !== undefined}
          />
          <CompactSelect
            label="Bathrooms"
            value={intent.bathrooms === undefined ? "any" : String(intent.bathrooms)}
            onValueChange={(v) => onChange({ bathrooms: numOrUndef(v) })}
            options={BATH_OPTIONS}
            display={intent.bathrooms === undefined ? "Baths" : `${intent.bathrooms}+ baths`}
            active={intent.bathrooms !== undefined}
          />
          <CompactSelect
            label="Property type"
            value={intent.propertyType ?? "any"}
            onValueChange={(v) => onChange({ propertyType: v === "any" ? undefined : (v as PropertyType) })}
            options={[
              { value: "any", label: "Any type" },
              ...PROPERTY_TYPES.map((t) => ({ value: t, label: typeCounts.has(t) ? `${t} (${typeCounts.get(t)})` : t })),
            ]}
            display={intent.propertyType ?? "Type"}
            active={Boolean(intent.propertyType)}
          />
          <CompactSelect
            label="Stay length"
            value={intent.stayMonths === undefined ? "any" : String(intent.stayMonths)}
            onValueChange={(v) => onChange({ stayMonths: numOrUndef(v) })}
            options={STAY_OPTIONS.some((o) => o.value === String(intent.stayMonths)) || intent.stayMonths === undefined ? STAY_OPTIONS : [...STAY_OPTIONS, { value: String(intent.stayMonths), label: `${intent.stayMonths} months` }]}
            display={intent.stayMonths === undefined ? "Stay length" : `${intent.stayMonths} mo stay`}
            active={intent.stayMonths !== undefined}
          />
        </div>
        <ToggleChip pressed={Boolean(intent.petFriendly)} onClick={() => onChange({ petFriendly: intent.petFriendly ? undefined : true })}>
          Pets OK
        </ToggleChip>
        <ToggleChip
          pressed={Boolean(intent.utilitiesIncluded)}
          onClick={() => onChange({ utilitiesIncluded: intent.utilitiesIncluded ? undefined : true })}
        >
          Utilities included
        </ToggleChip>
        <ToggleChip pressed={Boolean(intent.parkingIncluded)} onClick={() => onChange({ parkingIncluded: intent.parkingIncluded ? undefined : true })}>
          Parking
        </ToggleChip>
        <TagsMenu intent={intent} facets={facets} onChange={onChange} />
        {count > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={onReset} className="press h-9 shrink-0 rounded-full px-3 text-muted-foreground">
            Clear all
          </Button>
        )}
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b border-border px-6 py-4 text-left">
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Changes apply as you go.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-7 overflow-y-auto px-6 py-6">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-foreground">Monthly price</legend>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="filter-min" className="text-xs text-muted-foreground">
                    Min
                  </Label>
                  <Input
                    id="filter-min"
                    key={`min-${intent.minPrice ?? ""}`}
                    inputMode="numeric"
                    placeholder="No min"
                    defaultValue={intent.minPrice ?? ""}
                    onBlur={(e) => {
                      onChange({ minPrice: parseMoney(e.target.value) });
                    }}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    className="mt-1 h-11"
                  />
                </div>
                <div>
                  <Label htmlFor="filter-max" className="text-xs text-muted-foreground">
                    Max
                  </Label>
                  <Input
                    id="filter-max"
                    key={`max-${intent.maxPrice ?? ""}`}
                    inputMode="numeric"
                    placeholder="No max"
                    defaultValue={intent.maxPrice ?? ""}
                    onBlur={(e) => {
                      onChange({ maxPrice: parseMoney(e.target.value) });
                    }}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    className="mt-1 h-11"
                  />
                </div>
              </div>
            </fieldset>
            <Segmented
              label="Bedrooms"
              options={ROOM_OPTIONS}
              value={intent.bedrooms === undefined ? "any" : String(intent.bedrooms)}
              onChange={(v) => onChange({ bedrooms: numOrUndef(v) })}
            />
            <Segmented
              label="Bathrooms"
              options={BATH_OPTIONS}
              value={intent.bathrooms === undefined ? "any" : String(intent.bathrooms)}
              onChange={(v) => onChange({ bathrooms: numOrUndef(v) })}
            />
            <Segmented
              label="Property type"
              options={[{ value: "any", label: "Any" }, ...PROPERTY_TYPES.map((t) => ({ value: t, label: t }))]}
              value={intent.propertyType ?? "any"}
              onChange={(v) => onChange({ propertyType: v === "any" ? undefined : (v as PropertyType) })}
            />
            <Segmented
              label="Stay length"
              options={STAY_OPTIONS.map((o) => ({ ...o, label: o.value === "any" ? "Any" : `${o.value} mo` }))}
              value={intent.stayMonths === undefined ? "any" : String(intent.stayMonths)}
              onChange={(v) => onChange({ stayMonths: numOrUndef(v) })}
            />
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-foreground">Must have</legend>
              <div className="flex flex-wrap gap-2">
                <ToggleChip pressed={Boolean(intent.petFriendly)} onClick={() => onChange({ petFriendly: intent.petFriendly ? undefined : true })}>
                  Pets OK
                </ToggleChip>
                <ToggleChip
                  pressed={Boolean(intent.utilitiesIncluded)}
                  onClick={() => onChange({ utilitiesIncluded: intent.utilitiesIncluded ? undefined : true })}
                >
                  Utilities included
                </ToggleChip>
                <ToggleChip
                  pressed={Boolean(intent.parkingIncluded)}
                  onClick={() => onChange({ parkingIncluded: intent.parkingIncluded ? undefined : true })}
                >
                  Parking
                </ToggleChip>
              </div>
            </fieldset>
            {TAG_GROUPS.map((g) => (
              <fieldset key={g.id}>
                <legend className="mb-2 text-sm font-medium text-foreground">{g.label}</legend>
                <div className="flex flex-wrap gap-2">
                  {tagsInGroup(g.id).map((t) => {
                    const on = intent.tags.includes(t.id);
                    const c = facets?.tags.find((f) => f.id === t.id)?.count;
                    return (
                      <ToggleChip
                        key={t.id}
                        pressed={on}
                        onClick={() => onChange({ tags: on ? intent.tags.filter((x) => x !== t.id) : [...intent.tags, t.id] })}
                      >
                        {t.label}
                        {c !== undefined && <span className="tabular-nums opacity-70">{c}</span>}
                      </ToggleChip>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
          <SheetFooter className="flex-row items-center justify-between gap-3 border-t border-border px-6 py-4 sm:justify-between">
            <Button type="button" variant="ghost" onClick={onReset} disabled={count === 0}>
              Clear all
            </Button>
            <Button type="button" onClick={() => setSheetOpen(false)} className="press">
              {total === undefined ? "Show homes" : `Show ${total}${approximate ? "+" : ""} home${total === 1 ? "" : "s"}`}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default ListingFilters;
