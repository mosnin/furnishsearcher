import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import type { PublicListing } from "@/lib/seo/listing";
import { isoDate } from "./http";

type SearchRow = FunctionReturnType<typeof api.search.listings>["page"][number];

const httpsPhotos = (photos: string[]) =>
  photos.filter((photo) => /^https:\/\//.test(photo));

/**
 * A search result for agents. City-level location only: no street address,
 * ZIP or map position.
 */
export function searchResult(row: SearchRow, base: string) {
  return {
    id: row._id,
    publicId: row.publicId ?? null,
    url: `${base}/listings/${row._id}`,
    title: row.title,
    unitName: row.unitName ?? null,
    city: row.city,
    state: row.state,
    propertyType: row.propertyType,
    price: row.price,
    currency: "USD",
    pricePeriod: "month",
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    minStayMonths: Math.max(1, row.minStay),
    availableFrom: isoDate(row.availableFrom),
    matchedMoveIn: isoDate(row.matchedMoveIn),
    matchedMoveOut: isoDate(row.matchedMoveOut),
    petFriendly: row.petFriendly,
    utilitiesIncluded: row.utilitiesIncluded,
    parkingIncluded: row.parkingIncluded,
    amenities: row.amenities,
    photo: httpsPhotos(row.photos)[0] ?? null,
  };
}

/** The public listing for agents: the same fields a visitor reads on the page. */
export function listingDetail(listing: PublicListing, base: string) {
  const details = listing.details;
  return {
    id: listing._id,
    publicId: listing.publicId ?? null,
    url: `${base}/listings/${listing._id}`,
    title: listing.title,
    unitName: listing.unitName ?? null,
    description: listing.description,
    city: listing.city,
    state: listing.state,
    propertyType: listing.propertyType,
    price: listing.price,
    currency: "USD",
    pricePeriod: "month",
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    maxOccupancy: listing.maxOccupancy ?? null,
    minStayMonths: Math.max(1, listing.minStay),
    availableFrom: isoDate(listing.availableFrom),
    petFriendly: listing.petFriendly,
    utilitiesIncluded: listing.utilitiesIncluded,
    parkingIncluded: listing.parkingIncluded,
    amenities: listing.amenities,
    photos: httpsPhotos(listing.photos),
    rooms: details?.rooms ?? [],
    bathroomDetails: details?.bathroomDetails ?? [],
    fees: (details?.fees ?? []).map((fee) => ({
      name: fee.name,
      amount: fee.amount,
      currency: "USD",
      frequency: fee.frequency,
      refundable: fee.refundable,
    })),
    houseRules: {
      smoking: details?.smoking ?? "unspecified",
      maxVehicles: details?.maxVehicles ?? null,
      notes: details?.rules || null,
    },
    nearbyFacilities: details?.facilities ?? [],
    cancellationPolicy: details?.cancellationPolicy ?? null,
    owner: listing.landlord
      ? {
          id: listing.landlord._id,
          name: listing.landlord.name,
          url: `${base}/landlords/${listing.landlord._id}`,
          memberSince: isoDate(listing.landlord.createdAt),
        }
      : null,
    createdAt: isoDate(listing.createdAt),
  };
}
