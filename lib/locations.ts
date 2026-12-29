import countries from "./countries.json";

export const US_STATES: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
};

// Keep the existing region field compatible with US state abbreviations.
// Elsewhere the canonical country name avoids ambiguous codes such as CA.
export const REGIONS: Record<string, string> = {
  ...US_STATES,
  ...Object.fromEntries(Object.values(countries)
    .filter(name => name !== "United States" && name !== "Georgia")
    .map(name => [name, name])),
  "Georgia (country)": "Georgia (country)",
};

export function foldPlace(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
}

export const COUNTRY_ALIASES: Record<string, string> = {
  uk: "United Kingdom", england: "United Kingdom", scotland: "United Kingdom",
  wales: "United Kingdom", "great britain": "United Kingdom", britain: "United Kingdom",
  uae: "United Arab Emirates", brasil: "Brazil", espana: "Spain", italia: "Italy",
  deutschland: "Germany", nederland: "Netherlands", "the netherlands": "Netherlands",
  "czech republic": "Czechia", turkey: "Türkiye", "new zealand": "New Zealand",
};
const regionKeys = new Map([
  ...Object.entries(REGIONS).map(([key, value]) => [foldPlace(value), key] as const),
  ...Object.entries(COUNTRY_ALIASES),
]);

export function normalizeState(value: string) {
  const text = value.trim();
  if (Object.hasOwn(US_STATES, text.toUpperCase())) return text.toUpperCase();
  return regionKeys.get(foldPlace(text)) ?? text.toUpperCase();
}

export function normalizeCity(value: string) {
  return foldPlace(value);
}
