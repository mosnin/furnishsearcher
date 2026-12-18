import { PROPERTY_TYPES } from "./search-options";

/** Option lists shared by the landlord new-listing wizard and edit page (area G). */
export const PROPERTY_TYPE_OPTIONS = PROPERTY_TYPES.map((type) => ({
  value: type,
  label: type,
}));

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export const BEDROOM_OPTIONS = [
  { value: "0", label: "Studio (no separate bedroom)" },
  ...Array.from({ length: 10 }, (_, i) => ({
    value: String(i + 1),
    label: plural(i + 1, "bedroom", "bedrooms"),
  })),
];

export const BATHROOM_OPTIONS = Array.from({ length: 16 }, (_, i) => {
  const n = (i + 1) / 2;
  return { value: String(n), label: plural(n, "bathroom", "bathrooms") };
});

export const MIN_STAY_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: plural(i + 1, "month", "months"),
}));
