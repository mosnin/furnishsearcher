import { userError } from "../convex/lib/errors";
export interface ListingDetails {
  bathroomDetails?: { name: string; description: string }[];
  rooms: { name: string; beds: string }[];
  fees: {
    name: string;
    amount: number;
    refundable: boolean;
    frequency: "once" | "monthly";
  }[];
  smoking: "unspecified" | "allowed" | "prohibited";
  maxVehicles?: number;
  rules: string;
  facilities: { name: string; miles: number }[];
  checkInInstructions?: string;
  cancellationPolicy?: "flexible" | "moderate" | "strict";
}
export const emptyListingDetails = (): ListingDetails => ({
  rooms: [],
  fees: [],
  smoking: "unspecified",
  rules: "",
  facilities: [],
});
export function validateListingDetails(
  details: ListingDetails,
): ListingDetails {
  const text = (value: string, label: string, max: number, required = true) => {
    const clean = value.trim();
    if ((required && !clean) || clean.length > max)
      throw userError(
        `${label} must be ${required ? "1" : "0"}–${max} characters.`,
      );
    return clean;
  };
  if (
    (details.bathroomDetails?.length ?? 0) > 30 ||
    details.rooms.length > 30 ||
    details.fees.length > 20 ||
    details.facilities.length > 20
  )
    throw userError(
      "Use at most 30 bathrooms, 30 rooms, 20 fees, and 20 nearby facilities.",
    );
  if (
    details.maxVehicles !== undefined &&
    (!Number.isInteger(details.maxVehicles) ||
      details.maxVehicles < 0 ||
      details.maxVehicles > 30)
  )
    throw userError("Maximum vehicles must be 0–30.");
  // The stay policy (check-in instructions, cancellation policy) is saved by
  // `bookings.setStayPolicy` only; see `withStayPolicy` below.
  const {
    checkInInstructions: _checkInInstructions,
    cancellationPolicy: _cancellationPolicy,
    ...editable
  } = details;
  return {
    ...editable,
    ...(details.bathroomDetails
      ? {
          bathroomDetails: details.bathroomDetails.map((room) => ({
            name: text(room.name, "Bathroom name", 80),
            description: text(room.description, "Bathroom description", 300),
          })),
        }
      : {}),
    rooms: details.rooms.map((room) => ({
      name: text(room.name, "Room name", 80),
      beds: text(room.beds, "Bed configuration", 300),
    })),
    fees: details.fees.map((fee) => {
      if (
        !Number.isFinite(fee.amount) ||
        fee.amount < 0 ||
        fee.amount > 1_000_000 ||
        Math.abs(fee.amount * 100 - Math.round(fee.amount * 100)) > 0.000001
      )
        throw userError(
          "Fee amounts must be valid dollar amounts with at most two decimal places.",
        );
      return { ...fee, name: text(fee.name, "Fee name", 80) };
    }),
    rules: text(details.rules, "House rules", 4000, false),
    facilities: details.facilities.map((facility) => {
      if (
        !Number.isFinite(facility.miles) ||
        facility.miles < 0 ||
        facility.miles > 500
      )
        throw userError("Facility distance must be 0–500 miles.");
      return { ...facility, name: text(facility.name, "Facility name", 160) };
    }),
  };
}

// ---------------------------------------------------------------------------
// Stay policy (area B): private check-in instructions and the public
// cancellation policy. They are saved through `bookings.setStayPolicy`, not
// through the listing editor's content save, so editing a door code never
// sends a listing back to staff review.

export type CancellationPolicy = "flexible" | "moderate" | "strict";
export const CANCELLATION_POLICIES: Record<
  CancellationPolicy,
  { label: string; summary: string }
> = {
  flexible: {
    label: "Flexible",
    summary:
      "Full refund when the traveler cancels at least 7 days before check-in. Closer to check-in, 7 days of rent are kept. Ending a stay early takes 15 days’ notice.",
  },
  moderate: {
    label: "Moderate",
    summary:
      "Full refund when the traveler cancels at least 30 days before check-in, half of the first month’s rent at 15 to 29 days, and no refund of the first month after that. Ending a stay early takes 30 days’ notice.",
  },
  strict: {
    label: "Strict",
    summary:
      "Full refund when the traveler cancels at least 60 days before check-in, half of the first month’s rent at 30 to 59 days, and no refund of the first month after that. Ending a stay early takes 45 days’ notice.",
  },
};
export const CANCELLATION_POLICY_NOTE =
  "This is the owner’s stated policy. Refunds are arranged directly with the owner; Getaway does not take payment.";
export const CHECK_IN_MAX = 2000;

export type StayPolicy = {
  checkInInstructions?: string;
  cancellationPolicy?: CancellationPolicy;
};
/** Trims and bounds the policy fields; empty instructions are removed. */
export function validateStayPolicy(policy: StayPolicy): StayPolicy {
  const instructions = policy.checkInInstructions?.trim() ?? "";
  if (instructions.length > CHECK_IN_MAX)
    throw userError(
      `Check-in instructions must be ${CHECK_IN_MAX.toLocaleString("en-US")} characters or fewer.`,
    );
  if (
    policy.cancellationPolicy !== undefined &&
    !(policy.cancellationPolicy in CANCELLATION_POLICIES)
  )
    throw userError("Choose a flexible, moderate or strict cancellation policy.");
  return {
    ...(instructions ? { checkInInstructions: instructions } : {}),
    ...(policy.cancellationPolicy
      ? { cancellationPolicy: policy.cancellationPolicy }
      : {}),
  };
}

/**
 * Carries the stored stay policy over a content save. `validateListingDetails`
 * drops both fields from editor input, so a save that replaces `details` must
 * re-attach the stored ones or it would erase them (and count as a content
 * change). Use: `withStayPolicy(validateListingDetails(input), listing.details)`.
 */
export function withStayPolicy(
  details: ListingDetails,
  stored: Pick<ListingDetails, "checkInInstructions" | "cancellationPolicy"> | undefined,
): ListingDetails {
  return {
    ...details,
    ...(stored?.checkInInstructions !== undefined
      ? { checkInInstructions: stored.checkInInstructions }
      : {}),
    ...(stored?.cancellationPolicy !== undefined
      ? { cancellationPolicy: stored.cancellationPolicy }
      : {}),
  };
}
