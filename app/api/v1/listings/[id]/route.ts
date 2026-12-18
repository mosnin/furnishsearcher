import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CACHE_PUBLIC, LISTING_ID_RE, apiError, baseUrl, convexClient, isoDate, json, options } from "../../_lib";

export const OPTIONS = options;

/** GET /api/v1/listings/:id — public projection of an active listing. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!LISTING_ID_RE.test(id)) return apiError(400, "invalid_id", "Listing id is not valid.");

  const client = convexClient();
  if (!client) return apiError(503, "unavailable", "Listings are not available right now.");

  let listing;
  try {
    listing = await client.query(api.listings.getById, { id: id as Id<"listings"> });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Malformed ids fail Convex argument validation: treat as not found.
    if (/validator|Invalid argument|not a valid ID|Unable to decode/i.test(msg)) {
      return apiError(404, "not_found", "Listing not found.");
    }
    console.error("[api/v1/listings]", msg);
    return apiError(502, "upstream_error", "Could not load the listing. Please try again.");
  }
  if (!listing || listing.status !== "active") return apiError(404, "not_found", "Listing not found.");

  const base = baseUrl(req);
  const host = listing.host;
  return json(
    {
      id: listing._id,
      url: `${base}/listings/${listing._id}`,
      title: listing.title,
      description: listing.description,
      city: listing.city,
      state: listing.state,
      propertyType: listing.propertyType,
      price: listing.price,
      currency: "USD",
      pricePeriod: "month",
      securityDeposit: listing.securityDeposit ?? null,
      cleaningFee: listing.cleaningFee ?? null,
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      maxGuests: listing.maxGuests ?? null,
      minStayMonths: listing.minStay,
      maxStayMonths: listing.maxStay ?? null,
      availableFrom: isoDate(listing.availableFrom),
      petFriendly: listing.petFriendly,
      utilitiesIncluded: listing.utilitiesIncluded,
      parkingIncluded: listing.parkingIncluded,
      amenities: listing.amenities,
      tags: listing.tags,
      houseRules: listing.houseRules ?? null,
      cancellationPolicy: listing.cancellationPolicy ?? null,
      cancellationPolicyUrl: `${base}/cancellation-policy`,
      photos: listing.photos,
      hasVideo: Boolean(listing.video),
      rating:
        listing.ratingCount > 0 && listing.ratingAvg !== undefined ? { average: listing.ratingAvg, count: listing.ratingCount } : null,
      approximateLocation: listing.lat !== undefined && listing.lng !== undefined ? { lat: listing.lat, lng: listing.lng } : null,
      host: host
        ? {
            id: host._id,
            name: host.name,
            url: `${base}/landlords/${host._id}`,
            memberSince: isoDate(host.createdAt),
            identityVerified: host.identityVerified,
            phoneVerified: host.phoneVerified,
            activeListingCount: host.activeListingCount,
            reviewCount: host.reviewCount,
            reviewAverage: host.reviewAvg,
          }
        : null,
      createdAt: isoDate(listing.createdAt),
      updatedAt: isoDate(listing.updatedAt),
    },
    { cache: CACHE_PUBLIC }
  );
}
