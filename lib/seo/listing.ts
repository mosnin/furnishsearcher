import { cache } from "react";
import type { Metadata } from "next";
import type { FunctionReturnType } from "convex/server";
import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { SITE_NAME, absoluteUrl, clip } from "./site";

/** What `listings.getById` returns to an anonymous visitor. */
export type PublicListing = NonNullable<
  FunctionReturnType<typeof api.listings.getById>
>;

export type ListingLoad =
  | { status: "ok"; listing: PublicListing }
  /** Not public: a draft, a removed listing or an id that does not parse. */
  | { status: "missing" }
  /** The backend did not answer in time; the client page still loads live. */
  | { status: "unknown" };

/** Convex document ids: lowercase base32 text. */
export const LISTING_ID = /^[a-z0-9]{16,64}$/;
export const LISTING_FETCH_TIMEOUT_MS = 2500;

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

const INVALID_ID =
  /ArgumentValidationError|does not match validator|Invalid ID|not a valid ID|Unable to decode/i;

/**
 * Loads a listing the way an anonymous visitor sees it, for metadata, JSON-LD
 * and the agent API. Search engines are anonymous, so owner-only drafts are never
 * described. React `cache` shares one fetch between `generateMetadata` and the page.
 */
export const loadPublicListing = cache(
  async (id: string): Promise<ListingLoad> => {
    if (!LISTING_ID.test(id)) return { status: "missing" };
    if (!process.env.NEXT_PUBLIC_CONVEX_URL) return { status: "unknown" };
    try {
      const listing = await withTimeout(
        fetchQuery(api.listings.getById, { id: id as Id<"listings"> }),
        LISTING_FETCH_TIMEOUT_MS,
      );
      if (!listing || !listing.isPublic) return { status: "missing" };
      return { status: "ok", listing };
    } catch (error) {
      if (INVALID_ID.test(String(error))) return { status: "missing" };
      return { status: "unknown" };
    }
  },
);

const bedroomLabel = (n: number) =>
  n === 0 ? "Studio" : `${n} ${n === 1 ? "bedroom" : "bedrooms"}`;
const bathroomLabel = (n: number) =>
  `${n} ${n === 1 ? "bathroom" : "bathrooms"}`;
const monthly = (price: number) =>
  `$${Math.round(price).toLocaleString("en-US")} per month`;

/** One plain sentence about the listing, at city level only. */
export function listingSummary(listing: PublicListing) {
  return `${listing.propertyType} in ${listing.city}, ${listing.state}. ${bedroomLabel(listing.bedrooms)}, ${bathroomLabel(listing.bathrooms)}, ${monthly(listing.price)}.`;
}

export function listingMetadata(load: ListingLoad, id: string): Metadata {
  if (load.status !== "ok")
    return {
      title: "Furnished monthly rental",
      description: `Furnished monthly rental on ${SITE_NAME}.`,
      // A listing that is not public must not be indexed; an outage only
      // withholds the description.
      robots:
        load.status === "missing" ? { index: false, follow: false } : undefined,
      alternates: LISTING_ID.test(id)
        ? { canonical: absoluteUrl(`/listings/${id}`) }
        : undefined,
    };
  const listing = load.listing;
  const title = `${listing.title} in ${listing.city}, ${listing.state}`;
  const description = clip(
    `${listingSummary(listing)} ${listing.description}`,
    160,
  );
  const url = absoluteUrl(`/listings/${listing._id}`);
  const image = listing.photos.find((photo) => /^https:\/\//.test(photo));
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      url,
      images: image ? [{ url: image, alt: listing.title }] : undefined,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : undefined,
    },
  };
}

const SCHEMA_TYPES: Record<string, string> = {
  Apartment: "Apartment",
  Condo: "Apartment",
  Studio: "Apartment",
  House: "House",
  Townhouse: "House",
  Room: "Room",
};

/**
 * schema.org description of a public listing: an `Offer` of an accommodation at
 * a monthly price. The address is the city, state and country only. The street
 * address, ZIP and map position are never included.
 */
export function listingJsonLd(listing: PublicListing) {
  const url = absoluteUrl(`/listings/${listing._id}`);
  const accommodation: Record<string, unknown> = {
    "@type": SCHEMA_TYPES[listing.propertyType] ?? "Accommodation",
    name: listing.title,
    description: clip(listing.description, 500),
    url,
    image: listing.photos
      .filter((photo) => /^https:\/\//.test(photo))
      .slice(0, 5),
    address: {
      "@type": "PostalAddress",
      addressLocality: listing.city,
      addressRegion: listing.state,
      addressCountry: "US",
    },
    numberOfBedrooms: listing.bedrooms,
    numberOfBathroomsTotal: listing.bathrooms,
    petsAllowed: listing.petFriendly,
    amenityFeature: listing.amenities.slice(0, 20).map((name) => ({
      "@type": "LocationFeatureSpecification",
      name,
      value: true,
    })),
  };
  if (listing.maxOccupancy)
    accommodation.occupancy = {
      "@type": "QuantitativeValue",
      maxValue: listing.maxOccupancy,
    };
  return {
    "@context": "https://schema.org",
    "@type": "Offer",
    url,
    price: listing.price,
    priceCurrency: "USD",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: listing.price,
      priceCurrency: "USD",
      unitCode: "MON",
    },
    availabilityStarts: new Date(listing.availableFrom)
      .toISOString()
      .slice(0, 10),
    eligibleDuration: {
      "@type": "QuantitativeValue",
      minValue: Math.max(1, listing.minStay),
      unitCode: "MON",
    },
    itemOffered: accommodation,
  };
}
