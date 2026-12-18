import { z } from "zod";
import { PROPERTY_TYPES, US_STATES, normalizeState, sanitizeTags } from "@/lib/taxonomy";
import type { PhotoItem } from "@/components/photo-upload";

/** Amenities hosts tick. Pets, utilities and parking are separate switches (they drive filters). */
export const AMENITY_OPTIONS = [
  "WiFi",
  "Washer/Dryer",
  "Air Conditioning",
  "Heating",
  "Kitchen",
  "Dishwasher",
  "Workspace",
  "TV",
  "Gym",
  "Pool",
  "Balcony",
  "Elevator",
  "Doorman",
] as const;

export const CANCELLATION_POLICIES = [
  {
    id: "flexible",
    label: "Flexible",
    description: "Most generous for guests: the widest refund window. Best for attracting last-minute and travel-nurse bookings.",
  },
  {
    id: "moderate",
    label: "Moderate",
    description: "A balance between guest flexibility and protecting your booked months.",
  },
  {
    id: "strict",
    label: "Strict",
    description: "Fewest refunds for guests. Suits homes in high demand where a late cancellation is hard to re-book.",
  },
] as const;

export type CancellationPolicy = (typeof CANCELLATION_POLICIES)[number]["id"];

const DAY = 86_400_000;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" -> UTC midnight ms (never local midnight; avoids off-by-one in US time zones). */
export function dateInputToUtc(value: string): number | null {
  if (!isoDate.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  return check.getUTCMonth() === m - 1 && check.getUTCDate() === d ? ms : null;
}

export const utcToDateInput = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The user's local calendar date as YYYY-MM-DD (what they mean by "today"). */
export function localTodayInput(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const intIn = (min: number, max: number) => (s: string) => /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max;
const moneyIn = (min: number, max: number) => (s: string) => /^\d+(\.\d{1,2})?$/.test(s) && Number(s) >= min && Number(s) <= max;
const optional = (check: (s: string) => boolean) => (s: string) => s.trim() === "" || check(s.trim());

export const listingSchema = z
  .object({
    title: z.string().trim().min(3, "Add a title of at least 3 characters").max(120, "Keep the title under 120 characters"),
    propertyType: z.enum(PROPERTY_TYPES, { errorMap: () => ({ message: "Choose a property type" }) }),
    description: z
      .string()
      .trim()
      .min(50, "Describe the home in at least 50 characters")
      .max(5000, "Keep the description under 5,000 characters"),

    address: z.string().trim().min(3, "Enter the street address").max(200),
    city: z.string().trim().min(2, "Enter the city").max(80),
    state: z.string().refine((s) => !!normalizeState(s), "Choose a state"),
    zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/, "ZIP must be 5 digits"),

    price: z.string().refine(moneyIn(100, 100000), "Monthly rent between $100 and $100,000"),
    bedrooms: z.string().refine(intIn(0, 20), "Choose bedrooms"),
    bathrooms: z.string().refine((s) => /^\d+(\.5)?$/.test(s) && Number(s) <= 20, "Choose bathrooms"),
    maxGuests: z.string().refine(intIn(1, 30), "Between 1 and 30 guests"),
    availableFrom: z.string().refine((s) => {
      const ms = dateInputToUtc(s);
      return ms !== null && ms < Date.now() + 3 * 365 * DAY;
    }, "Pick a date within the next 3 years"),
    amenities: z.array(z.string()).max(50),
    petFriendly: z.boolean(),
    utilitiesIncluded: z.boolean(),
    parkingIncluded: z.boolean(),

    photos: z
      .array(z.object({ value: z.string(), url: z.string() }))
      .min(1, "Add at least one photo")
      .max(30, "Up to 30 photos"),

    tags: z.array(z.string()).max(16, "Pick up to 16 tags"),

    minStay: z.string().refine(intIn(1, 24), "Choose a minimum stay"),
    maxStay: z.string().refine(optional(intIn(1, 36)), "Choose a maximum stay"),
    securityDeposit: z.string().refine(optional(moneyIn(0, 100000)), "Enter an amount up to $100,000"),
    cleaningFee: z.string().refine(optional(moneyIn(0, 10000)), "Enter an amount up to $10,000"),
    cancellationPolicy: z.enum(["flexible", "moderate", "strict"]),
    houseRules: z.string().max(2000, "Keep house rules under 2,000 characters"),
    checkInInstructions: z.string().max(2000, "Keep instructions under 2,000 characters"),
  })
  .superRefine((v, ctx) => {
    if (v.maxStay.trim() && /^\d+$/.test(v.minStay) && Number(v.maxStay) < Number(v.minStay)) {
      ctx.addIssue({ code: "custom", path: ["maxStay"], message: "Maximum stay must be at least the minimum stay" });
    }
  });

export type ListingFormValues = z.infer<typeof listingSchema>;
export type FieldName = keyof ListingFormValues;

export type StepId = "basics" | "location" | "details" | "photos" | "video" | "tags" | "terms" | "review";

export interface StepDef {
  id: StepId;
  label: string;
  fields: FieldName[];
}

export const ALL_STEPS: StepDef[] = [
  { id: "basics", label: "Basics", fields: ["title", "propertyType", "description"] },
  { id: "location", label: "Location", fields: ["address", "city", "state", "zip"] },
  {
    id: "details",
    label: "Details",
    fields: ["price", "bedrooms", "bathrooms", "maxGuests", "availableFrom", "amenities", "petFriendly", "utilitiesIncluded", "parkingIncluded"],
  },
  { id: "photos", label: "Photos", fields: ["photos"] },
  { id: "video", label: "Video", fields: [] },
  { id: "tags", label: "Tags", fields: ["tags"] },
  {
    id: "terms",
    label: "Terms",
    fields: ["minStay", "maxStay", "securityDeposit", "cleaningFee", "cancellationPolicy", "houseRules", "checkInInstructions"],
  },
  { id: "review", label: "Review", fields: [] },
];

export function emptyListingValues(): ListingFormValues {
  return {
    title: "",
    propertyType: undefined as unknown as ListingFormValues["propertyType"],
    description: "",
    address: "",
    city: "",
    state: "",
    zip: "",
    price: "",
    bedrooms: "1",
    bathrooms: "1",
    maxGuests: "2",
    availableFrom: localTodayInput(),
    amenities: [],
    petFriendly: false,
    utilitiesIncluded: false,
    parkingIncluded: false,
    photos: [],
    tags: [],
    minStay: "1",
    maxStay: "",
    securityDeposit: "",
    cleaningFee: "",
    cancellationPolicy: "moderate",
    houseRules: "",
    checkInInstructions: "",
  };
}

/** The listing document fields this form edits (as returned by listings.getForEdit). */
export interface EditableListing {
  title: string;
  propertyType: string;
  description: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  maxGuests?: number;
  availableFrom: number;
  amenities: string[];
  petFriendly: boolean;
  utilitiesIncluded: boolean;
  parkingIncluded: boolean;
  photos: string[];
  tags?: string[];
  minStay: number;
  maxStay?: number;
  securityDeposit?: number;
  cleaningFee?: number;
  cancellationPolicy?: CancellationPolicy;
  houseRules?: string;
  checkInInstructions?: string;
}

/** System tags (derived from amenities etc.) are re-derived on the server; hide them from the picker. */
const SYSTEM_DERIVED = new Set(["feature:pool", "feature:gym", "feature:in-unit-laundry", "feature:outdoor-space", "feature:fast-wifi"]);

export function valuesFromListing(l: EditableListing): ListingFormValues {
  const str = (n: number | undefined) => (n === undefined ? "" : String(n));
  return {
    title: l.title,
    propertyType: (PROPERTY_TYPES as readonly string[]).includes(l.propertyType)
      ? (l.propertyType as ListingFormValues["propertyType"])
      : (undefined as unknown as ListingFormValues["propertyType"]),
    description: l.description,
    address: l.address,
    city: l.city,
    state: normalizeState(l.state) ?? "",
    zip: l.zip,
    price: String(l.price),
    bedrooms: String(l.bedrooms),
    bathrooms: String(l.bathrooms),
    maxGuests: str(l.maxGuests ?? 2),
    availableFrom: utcToDateInput(l.availableFrom),
    amenities: l.amenities,
    petFriendly: l.petFriendly,
    utilitiesIncluded: l.utilitiesIncluded,
    parkingIncluded: l.parkingIncluded,
    photos: l.photos.map((url) => ({ value: url, url }) satisfies PhotoItem),
    tags: (l.tags ?? []).filter((t) => !SYSTEM_DERIVED.has(t)),
    minStay: String(l.minStay),
    maxStay: str(l.maxStay),
    securityDeposit: str(l.securityDeposit),
    cleaningFee: str(l.cleaningFee),
    cancellationPolicy: l.cancellationPolicy ?? "moderate",
    houseRules: l.houseRules ?? "",
    checkInInstructions: l.checkInInstructions ?? "",
  };
}

/** Backend payload for listings.create / listings.update. */
export function toPayload(v: ListingFormValues) {
  const num = (s: string) => (s.trim() === "" ? undefined : Number(s));
  return {
    title: v.title.trim(),
    propertyType: v.propertyType,
    description: v.description.trim(),
    address: v.address.trim(),
    city: v.city.trim(),
    state: normalizeState(v.state) ?? v.state,
    zip: v.zip.trim(),
    price: Number(v.price),
    bedrooms: Number(v.bedrooms),
    bathrooms: Number(v.bathrooms),
    maxGuests: Number(v.maxGuests),
    availableFrom: dateInputToUtc(v.availableFrom)!,
    amenities: v.amenities,
    petFriendly: v.petFriendly,
    utilitiesIncluded: v.utilitiesIncluded,
    parkingIncluded: v.parkingIncluded,
    photos: v.photos.map((p) => p.value),
    tags: sanitizeTags(v.tags),
    minStay: Number(v.minStay),
    maxStay: num(v.maxStay),
    securityDeposit: num(v.securityDeposit),
    cleaningFee: num(v.cleaningFee),
    cancellationPolicy: v.cancellationPolicy,
    houseRules: v.houseRules.trim(),
    checkInInstructions: v.checkInInstructions.trim(),
  };
}

export type ListingPayload = ReturnType<typeof toPayload>;

/** Only the keys whose value differs from `before` (for listings.update). */
export function changedFields(before: ListingPayload, after: ListingPayload): Partial<ListingPayload> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(after) as (keyof ListingPayload)[]) {
    if (after[key] === undefined) continue;
    if (JSON.stringify(after[key]) !== JSON.stringify(before[key])) out[key] = after[key];
  }
  return out as Partial<ListingPayload>;
}

/** Optional numeric fields the server can unset when the host empties them. */
const CLEARABLE = ["maxStay", "securityDeposit", "cleaningFee", "maxGuests"] as const;
export type ClearableField = (typeof CLEARABLE)[number];

/** Optional fields that had a value before and are now empty. */
export function clearedFields(before: ListingPayload, after: ListingPayload): ClearableField[] {
  return CLEARABLE.filter(
    (k) => (before as Record<string, unknown>)[k] !== undefined && (after as Record<string, unknown>)[k] === undefined
  );
}

/** Fields whose change sends a live listing back to moderation (mirrors the server). */
export const REVIEWED_FIELDS: (keyof ListingPayload)[] = ["title", "description", "photos", "address", "city", "state", "zip"];

export const STATE_OPTIONS = Object.entries(US_STATES)
  .map(([code, name]) => ({ code, name }))
  .sort((a, b) => a.name.localeCompare(b.name));
