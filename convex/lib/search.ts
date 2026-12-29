import { listingAmenities } from "../../lib/listing-features";
import { distanceMiles } from "../../lib/geo";
import { publiclyVisible } from "./publication";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import {
  matchesSearch,
  availableSearchStay,
  type SearchFilters,
} from "../../lib/search";
import { DAY } from "../../lib/stays";
import { listingPhotos } from "./photos";
import { userError } from "./errors";
import { TAG_BY_ID } from "../../lib/taxonomy";

/** dataMigrations row that marks every listing as carrying `searchText`. */
export const SEARCH_TEXT_MIGRATION = "searchTextV1";

/**
 * The query string for the `search_text` index: the free words, then the words
 * each tag is described with. Convex reads at most 16 terms. The index ranks
 * by relevance; matchSearch then requires every word and every tag.
 */
export function searchIndexTerms(filters: SearchFilters): string | null {
  const words = [
    ...(filters.text ? filters.text.split(" ") : []),
    ...(filters.tags ?? []).flatMap((id) =>
      (TAG_BY_ID[id]?.describes ?? []).flatMap((phrase) =>
        phrase.split(/[^a-z0-9]+/),
      ),
    ),
  ].filter(Boolean);
  const unique = [...new Set(words)].slice(0, 16);
  return unique.length ? unique.join(" ") : null;
}
export async function matchSearch(
  ctx: QueryCtx | MutationCtx,
  listing: Doc<"listings">,
  filters: SearchFilters,
) {
  if (
    listing.status !== "active" ||
    listing.moderationHold ||
    !(await publiclyVisible(ctx, listing)) ||
    !matchesSearch(listing, filters)
  )
    return null;
  if (
    filters.propertyId &&
    filters.propertyId !== listing.publicId &&
    filters.propertyId !== listing._id
  )
    return null;
  let stay: { moveIn: number; moveOut: number } | null = null;
  if (filters.moveIn !== undefined && filters.moveOut !== undefined) {
    const earliest = filters.moveIn - (filters.flexibleDays ?? 0) * DAY,
      latest = filters.moveOut + (filters.flexibleDays ?? 0) * DAY;
    // Do not return a partial calendar as confirmed availability.
    const blocks = await ctx.db
      .query("availabilityBlocks")
      .withIndex("by_listing_start", (q) =>
        q.eq("listingId", listing._id).lt("startDate", latest),
      )
      .filter((q) => q.gt(q.field("endDate"), earliest))
      .take(4001);
    if (blocks.length > 4000)
      throw userError(
        "A property's calendar needs review before dates can be confirmed.",
      );
    stay = availableSearchStay(listing, blocks, filters);
    if (!stay) return null;
  }
  return {
    _id: listing._id,
    mapLatitude: listing.mapLatitude,
    mapLongitude: listing.mapLongitude,
    ...(filters.nearLatitude !== undefined &&
    listing.mapLatitude !== undefined &&
    listing.mapLongitude !== undefined
      ? {
          distanceMiles:
            Math.round(
              distanceMiles(
                {
                  latitude: filters.nearLatitude,
                  longitude: filters.nearLongitude!,
                },
                {
                  latitude: listing.mapLatitude,
                  longitude: listing.mapLongitude,
                },
              ) * 10,
            ) / 10,
        }
      : {}),
    publicId: listing.publicId,
    title: listing.title,
    unitName: listing.unitName,
    ...(listing.tags?.length ? { tags: listing.tags } : {}),
    propertyGroupId: listing.propertyGroupId,
    city: listing.city,
    state: listing.state,
    price: listing.price,
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    propertyType: listing.propertyType,
    photos: (await listingPhotos(ctx, listing)).photos.slice(0, 5),
    amenities: listingAmenities(listing),
    petFriendly: listing.petFriendly,
    utilitiesIncluded: listing.utilitiesIncluded,
    parkingIncluded: listing.parkingIncluded,
    availableFrom: listing.availableFrom,
    minStay: listing.minStay,
    views: listing.views,
    createdAt: listing.createdAt,
    ...(stay
      ? { matchedMoveIn: stay.moveIn, matchedMoveOut: stay.moveOut }
      : {}),
  };
}
