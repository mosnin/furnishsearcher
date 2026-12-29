import { bounds } from "./geo";
import { v } from "convex/values";
export const searchFields = {
  mapBounds: v.optional(bounds),
  nearLatitude: v.optional(v.number()),
  nearLongitude: v.optional(v.number()),
  radiusMiles: v.optional(v.number()),
  nearLabel: v.optional(v.string()),
  location: v.optional(v.string()),
  city: v.optional(v.string()),
  state: v.optional(v.string()),
  propertyId: v.optional(v.string()),
  propertyGroupId: v.optional(v.string()),
  minPrice: v.optional(v.number()),
  maxPrice: v.optional(v.number()),
  bedrooms: v.optional(v.number()),
  bathrooms: v.optional(v.number()),
  occupants: v.optional(v.number()),
  propertyType: v.optional(v.string()),
  propertyTypes: v.optional(v.array(v.string())),
  petFriendly: v.optional(v.boolean()),
  utilitiesIncluded: v.optional(v.boolean()),
  parkingIncluded: v.optional(v.boolean()),
  amenities: v.optional(v.array(v.string())),
  moveIn: v.optional(v.number()),
  moveOut: v.optional(v.number()),
  flexibleDays: v.optional(v.number()),
  tags: v.optional(v.array(v.string())),
  text: v.optional(v.string()),
  sort: v.optional(
    v.union(
      v.literal("recommended"),
      v.literal("newest"),
      v.literal("price_asc"),
      v.literal("price_desc"),
      v.literal("most_viewed"),
    ),
  ),
};
export const searchResult = v.object({
  mapLatitude: v.optional(v.number()),
  mapLongitude: v.optional(v.number()),
  distanceMiles: v.optional(v.number()),
  _id: v.id("listings"),
  publicId: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  title: v.string(),
  unitName: v.optional(v.string()),
  propertyGroupId: v.optional(v.id("properties")),
  city: v.string(),
  state: v.string(),
  price: v.number(),
  bedrooms: v.number(),
  bathrooms: v.number(),
  propertyType: v.string(),
  photos: v.array(v.string()),
  amenities: v.array(v.string()),
  petFriendly: v.boolean(),
  utilitiesIncluded: v.boolean(),
  parkingIncluded: v.boolean(),
  availableFrom: v.number(),
  minStay: v.number(),
  views: v.number(),
  createdAt: v.number(),
  matchedMoveIn: v.optional(v.number()),
  matchedMoveOut: v.optional(v.number()),
});
export const searchDeliveryStatus = v.union(
  v.literal("pending"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("unconfigured"),
  v.literal("suppressed"),
);

// Listing search fields owned by area A. Optional on `listings`. `tags` holds
// taxonomy ids (lib/taxonomy.ts) set through listings.setTags; `searchText`
// backs the `search_text` index and is rebuilt by listings.create, update and
// setTags (buildSearchText). listings.backfillSearchText fills older rows.
export const listingSearchFields = {
  tags: v.optional(v.array(v.string())),
  searchText: v.optional(v.string()),
};
