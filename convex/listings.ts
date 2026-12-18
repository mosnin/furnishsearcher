import { verifiedFeature } from "./lib/billing";
import { publicListingDetail } from "./lib/publicListingDetail";
import {
  publicListingCard,
  publicListingCardValidator,
} from "./lib/publicListingCard";
import { syncRecommendation } from "./lib/recommendations";
import { listingAmenities } from "../lib/listing-features";
import { findActiveUser } from "./lib/auth";
import { syncPhotoReferences } from "./lib/photoRetention";
import { profileImage } from "./lib/profileImages";
import {
  createPropertyGroup,
  validateUnitName,
  unitDeleteGuard,
} from "./lib/units";
import { setupIssues } from "./lib/unitSetup";
import { syncGeo, removeGeo } from "./lib/geo";
import { addressKey } from "../lib/geo";
import {
  contentIssues,
  publiclyVisible,
  readiness,
  ownerReadiness,
  reconcileListing,
  sameContent,
} from "./lib/publication";
import { readinessValidator } from "./publication";
import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { isAvailable, validateStay } from "../lib/stays";
import { nextListingId } from "./lib/listingIds";
import { normalizeCity, normalizeState } from "../lib/locations";
import { removeFeed } from "./lib/calendarFeeds";

import { listingDetails } from "./validators/listingDetails";
import {
  emptyListingDetails,
  validateListingDetails,
  withStayPolicy,
} from "../lib/listing-details";

import { billingMode } from "../lib/billing";
import { photoAsset } from "./validators/photos";
import { listingPhotos, validatePhotoAssets } from "./lib/photos";
import { userError } from "./lib/errors";
import { audit } from "./lib/audit";
import { notify } from "./lib/notify";
import { SEARCH_TEXT_MIGRATION } from "./lib/search";
import {
  MAX_LISTING_TAGS,
  TAG_BY_ID,
  buildSearchText,
} from "../lib/taxonomy";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

// Length caps for owner-entered text (04-backend-audit L3). Generous for
// real listings, small enough to keep documents and the search index bounded.
const TEXT_LIMITS = {
  title: [150, "Title"],
  description: [10000, "Description"],
  address: [200, "Address"],
  city: [100, "City"],
  state: [60, "State"],
  zip: [12, "ZIP code"],
  propertyType: [40, "Property type"],
} as const;
function checkListingText(
  fields: Partial<Record<keyof typeof TEXT_LIMITS, string>> & {
    amenities?: string[];
  },
) {
  for (const key of Object.keys(TEXT_LIMITS) as (keyof typeof TEXT_LIMITS)[]) {
    const [max, label] = TEXT_LIMITS[key];
    if ((fields[key]?.length ?? 0) > max)
      throw userError(
        `${label} must be at most ${max.toLocaleString("en-US")} characters.`,
      );
  }
  if ((fields.amenities?.length ?? 0) > 60)
    throw userError("Choose at most 60 amenities.");
}
/** The indexed text for a listing as stored now (lib/taxonomy buildSearchText). */
function listingSearchText(listing: Doc<"listings">) {
  return buildSearchText(listing);
}
const SAVED_BATCH = 500;
async function deleteSavedBatch(ctx: MutationCtx, listingId: Id<"listings">) {
  const saved = await ctx.db
    .query("savedListings")
    .withIndex("by_listing", (q) => q.eq("listingId", listingId))
    .take(SAVED_BATCH);
  for (const row of saved) await ctx.db.delete(row._id);
  if (saved.length === SAVED_BATCH)
    await ctx.scheduler.runAfter(0, internal.listings.deleteSavedForListing, {
      listingId,
    });
}

export const create = mutation({
  args: {
    parentListingId: v.optional(v.id("listings")),
    unitName: v.optional(v.string()),
    independentSpace: v.optional(v.boolean()),
    landlordId: v.id("users"),
    title: v.string(),
    description: v.string(),
    city: v.string(),
    state: v.string(),
    zip: v.string(),
    address: v.string(),
    price: v.number(),
    bedrooms: v.number(),
    bathrooms: v.number(),
    maxOccupancy: v.optional(v.number()),
    details: v.optional(listingDetails),
    propertyType: v.string(),
    amenities: v.array(v.string()),
    photos: v.array(v.string()),
    photoAssets: v.optional(v.array(photoAsset)),
    petFriendly: v.boolean(),
    utilitiesIncluded: v.boolean(),
    parkingIncluded: v.boolean(),
    availableFrom: v.number(),
    minStay: v.optional(v.number()),
  },
  returns: v.id("listings"),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller.role !== "admin" && caller._id !== args.landlordId) {
      throw userError("Not authorized");
    }
    checkListingText(args);

    const landlord = await ctx.db.get(args.landlordId);
    if (!landlord) throw userError("Landlord not found");

    if (
      args.maxOccupancy !== undefined &&
      (!Number.isInteger(args.maxOccupancy) ||
        args.maxOccupancy < 1 ||
        args.maxOccupancy > 30)
    )
      throw userError("Maximum occupancy must be 1–30.");
    if (args.photos.length)
      throw userError("Upload new photos using the photo editor.");
    const photoAssets = args.photoAssets
      ? await validatePhotoAssets(ctx, args.landlordId, args.photoAssets, [])
      : undefined;
    let group: import("./_generated/dataModel").Doc<"properties"> | undefined;
    let unitFields = {};
    if (args.parentListingId) {
      const parent = await ctx.db.get(args.parentListingId);
      if (
        !parent ||
        parent.landlordId !== args.landlordId ||
        !args.independentSpace
      )
        throw userError(
          "Choose your own property and confirm this is a separate rentable space.",
        );
      const current = parent.propertyGroupId
        ? await ctx.db.get(parent.propertyGroupId)
        : null;
      const root = current
        ? await ctx.db.get(current.primaryListingId)
        : parent;
      if (!root) throw userError("Main rental space is missing.");
      const issues = await setupIssues(ctx, root, current);
      if (issues.length) throw userError(issues.join(" "));
      if (addressKey(current ?? root) !== addressKey(args))
        throw userError("A unit must use the same property address.");
      group = await createPropertyGroup(ctx, root, caller._id);
      unitFields = {
        ...(await validateUnitName(ctx, group._id, args.unitName ?? "")),
        propertyGroupId: group._id,
        parentListingId: group.primaryListingId,
        propertyLocationVersion: group.locationVersion,
        mapLatitude: group.mapLatitude,
        mapLongitude: group.mapLongitude,
        locationConfirmedAt: group.locationConfirmedAt,
        independentSpaceConfirmedAt: Date.now(),
      };
    }
    const listingId = await ctx.db.insert("listings", {
      ...unitFields,
      revision: 1,
      approvalStatus: "pending",
      publicationRequested: false,
      publicId: await nextListingId(ctx),
      searchCity: normalizeCity(args.city),
      searchState: normalizeState(args.state),
      landlordId: args.landlordId,
      title: args.title,
      description: args.description,
      city: args.city,
      state: args.state,
      zip: args.zip,
      address: args.address,
      price: args.price,
      bedrooms: args.bedrooms,
      bathrooms: args.bathrooms,
      maxOccupancy: args.maxOccupancy,
      ...(args.details
        ? { details: validateListingDetails(args.details) }
        : {}),
      propertyType: args.propertyType,
      amenities: listingAmenities(args),
      photos: [],
      ...(photoAssets ? { photoAssets } : {}),
      petFriendly: args.petFriendly,
      utilitiesIncluded: args.utilitiesIncluded,
      parkingIncluded: args.parkingIncluded,
      availableFrom: args.availableFrom,
      minStay: args.minStay ?? 1,
      status: "pending",
      createdAt: Date.now(),
      views: 0,
      searchText: buildSearchText({
        ...args,
        amenities: listingAmenities(args),
      }),
    });
    await syncPhotoReferences(ctx, (await ctx.db.get(listingId))!);
    if (!group) await syncRecommendation(ctx, (await ctx.db.get(listingId))!);
    if (group) {
      await ctx.db.patch(group._id, { unitCount: group.unitCount + 1 });
      await syncGeo(ctx, (await ctx.db.get(listingId))!);
      await ctx.db.insert("unitAudit", {
        propertyId: group._id,
        listingId,
        actorId: caller._id,
        action: "unit_created",
        note: "Owner confirms a separate independently rentable space; content requires its own review",
        createdAt: Date.now(),
      });
    }
    return listingId;
  },
});

export const update = mutation({
  args: {
    id: v.id("listings"),
    unitName: v.optional(v.string()),
    details: v.optional(listingDetails),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    address: v.optional(v.string()),
    price: v.optional(v.number()),
    bedrooms: v.optional(v.number()),
    bathrooms: v.optional(v.number()),
    maxOccupancy: v.optional(v.union(v.number(), v.null())),
    propertyType: v.optional(v.string()),
    amenities: v.optional(v.array(v.string())),
    photos: v.optional(v.array(v.string())),
    photoAssets: v.optional(v.array(photoAsset)),
    petFriendly: v.optional(v.boolean()),
    utilitiesIncluded: v.optional(v.boolean()),
    parkingIncluded: v.optional(v.boolean()),
    availableFrom: v.optional(v.number()),
    minStay: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const {
      id,
      unitName,
      maxOccupancy,
      details,
      photoAssets,
      photos,
      ...fields
    } = args;
    if (
      maxOccupancy !== undefined &&
      maxOccupancy !== null &&
      (!Number.isInteger(maxOccupancy) || maxOccupancy < 1 || maxOccupancy > 30)
    )
      throw userError("Maximum occupancy must be 1–30.");
    checkListingText(fields);

    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const listing = await ctx.db.get(id);
    if (!listing) throw userError("Listing not found");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller.role !== "admin" && caller._id !== listing.landlordId) {
      throw userError("Not authorized to edit this listing");
    }

    const assets = photoAssets
      ? await validatePhotoAssets(ctx, listing.landlordId, photoAssets, [
          ...listing.photos,
          ...(listing.photoAssets ?? []).flatMap((a) =>
            a.legacyUrl ? [a.legacyUrl] : [],
          ),
        ])
      : undefined;
    if (
      photos &&
      !assets &&
      (photos.length > 30 ||
        photos.some((url) => !listing.photos.includes(url)))
    )
      throw userError("Upload new photos using the photo editor.");
    const updates = Object.fromEntries(
      Object.entries(fields).filter(([, val]) => val !== undefined),
    );

    if (unitName !== undefined && !listing.propertyGroupId)
      throw userError("Only grouped property spaces have unit names.");
    const names =
      unitName !== undefined
        ? await validateUnitName(
            ctx,
            listing.propertyGroupId!,
            unitName,
            listing._id,
          )
        : {};
    const patch = {
      ...names,
      ...updates,
      amenities: listingAmenities({
        amenities: args.amenities ?? listing.amenities,
        petFriendly: args.petFriendly ?? listing.petFriendly,
        parkingIncluded: args.parkingIncluded ?? listing.parkingIncluded,
        utilitiesIncluded: args.utilitiesIncluded ?? listing.utilitiesIncluded,
      }),
      ...(assets
        ? { photoAssets: assets, photos: [] }
        : photos
          ? { photos, photoAssets: undefined }
          : {}),
      // Stay policy is edited through bookings.setStayPolicy; keep it here.
      ...(details
        ? {
            details: withStayPolicy(
              validateListingDetails(details),
              listing.details,
            ),
          }
        : {}),
      ...(maxOccupancy !== undefined
        ? { maxOccupancy: maxOccupancy ?? undefined }
        : {}),
    };
    const locationChanged =
      addressKey({ ...listing, ...patch }) !== addressKey(listing);
    if (
      locationChanged &&
      (listing.firstPublishedAt || listing.propertyGroupId)
    )
      throw userError(
        "A published property's address is locked. Contact support for a minor correction; use a new listing for a different property.",
      );
    if (locationChanged) {
      await removeGeo(ctx, listing);
      const location = await ctx.db
        .query("listingLocations")
        .withIndex("by_listing", (q) => q.eq("listingId", id))
        .unique();
      if (location) await ctx.db.delete(location._id);
    }
    const changed = Object.entries(patch).some(([key, value]) => {
      if (key === "photos" && assets) return false;
      const previous =
        key === "photoAssets" && assets
          ? (listing.photoAssets ??
            listing.photos.map((legacyUrl) => ({ legacyUrl, caption: "" })))
          : key === "details"
            ? (listing.details ?? emptyListingDetails())
            : listing[key as keyof typeof listing];
      return !sameContent(value, previous);
    });
    await ctx.db.patch(id, {
      ...patch,
      ...(locationChanged
        ? {
            mapLatitude: undefined,
            mapLongitude: undefined,
            locationConfirmedAt: undefined,
          }
        : {}),
      ...(changed
        ? {
            revision: (listing.revision ?? 0) + 1,
            approvalStatus: "pending" as const,
            approvedRevision: undefined,
            status: "pending" as const,
          }
        : {}),
      ...(args.city !== undefined
        ? { searchCity: normalizeCity(args.city) }
        : {}),
      ...(args.state !== undefined
        ? { searchState: normalizeState(args.state) }
        : {}),
    });
    // Kept out of `patch` so a listing that predates searchText is not sent
    // back to review just because the field is filled in here.
    const saved = (await ctx.db.get(id))!;
    const searchText = listingSearchText(saved);
    if (saved.searchText !== searchText)
      await ctx.db.patch(id, { searchText });
    if (assets || photos)
      await syncPhotoReferences(ctx, (await ctx.db.get(id))!);
    if (!locationChanged && listing.mapLatitude !== undefined)
      await syncGeo(ctx, (await ctx.db.get(id))!);
    if (locationChanged || listing.mapLatitude === undefined)
      await syncRecommendation(ctx, (await ctx.db.get(id))!);
    if (changed)
      await ctx.scheduler.runAfter(0, internal.housingRequests.scanListing, {
        listingId: id,
        cursor: null,
      });
    return await ctx.db.get(id);
  },
});

export const publish = mutation({
  args: { id: v.id("listings") },
  returns: readinessValidator,
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const listing = await ctx.db.get(args.id);
    if (!listing) throw userError("Listing not found");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller.role !== "admin" && caller._id !== listing.landlordId) {
      throw userError("Not authorized");
    }

    if (listing.moderationHold)
      throw userError(
        "This listing is under staff review. Contact support before publishing.",
      );
    const approvalStatus =
      listing.approvalStatus === "rejected"
        ? "pending"
        : listing.approvalStatus;
    await ctx.db.patch(listing._id, {
      publicationRequested: true,
      ...(approvalStatus ? { approvalStatus } : {}),
    });
    return reconcileListing(ctx, {
      ...listing,
      publicationRequested: true,
      ...(approvalStatus ? { approvalStatus } : {}),
    });
  },
});

export const unpublish = mutation({
  args: { id: v.id("listings") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const listing = await ctx.db.get(args.id);
    if (!listing) throw userError("Listing not found");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller.role !== "admin" && caller._id !== listing.landlordId) {
      throw userError("Not authorized");
    }

    await ctx.db.patch(args.id, {
      status: "inactive",
      publicationRequested: false,
    });
    await syncGeo(ctx, { ...listing, status: "inactive" });
    await ctx.scheduler.runAfter(0, internal.publication.reconcileOwner, {
      userId: listing.landlordId,
      cursor: null,
    });
  },
});

export const deleteListing = mutation({
  args: { id: v.id("listings") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const listing = await ctx.db.get(args.id);
    if (!listing) throw userError("Listing not found");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller.role !== "admin" && caller._id !== listing.landlordId) {
      throw userError("Not authorized");
    }

    await unitDeleteGuard(ctx, listing, caller._id);

    const feeds = await ctx.db
      .query("calendarFeeds")
      .withIndex("by_listingId_and_provider", (q) => q.eq("listingId", args.id))
      .take(3);
    if (feeds.length > 2)
      throw userError("This property's calendar links require review.");
    for (const feed of feeds) await removeFeed(ctx, feed);
    // Indexed and batched (04-backend-audit M6): saves beyond one batch are
    // removed by a scheduled continuation.
    await deleteSavedBatch(ctx, args.id);
    await removeGeo(ctx, listing);
    const privateLocation = await ctx.db
      .query("listingLocations")
      .withIndex("by_listing", (q) => q.eq("listingId", listing._id))
      .unique();
    if (privateLocation) await ctx.db.delete(privateLocation._id);
    await syncPhotoReferences(ctx, listing, true);
    await ctx.db.delete(args.id);
    // Video rows and their Mux assets (area G).
    await ctx.scheduler.runAfter(0, internal.media.purgeListing, {
      listingId: args.id,
    });
    await audit(ctx, {
      actorId: caller._id,
      action: "listing.delete",
      targetType: "listings",
      targetId: args.id,
      detail: { title: listing.title, byOwner: caller._id === listing.landlordId },
    });
    await ctx.scheduler.runAfter(0, internal.publication.reconcileOwner, {
      userId: listing.landlordId,
      cursor: null,
    });
  },
});

export const getById = query({
  args: { id: v.id("listings") },
  handler: async (ctx, args) => {
    const listing = await ctx.db.get(args.id);
    if (!listing) return null;
    const identity = await ctx.auth.getUserIdentity();
    const caller = identity
      ? await findActiveUser(ctx, identity.subject)
      : null;
    const canManage =
      caller?._id === listing.landlordId || caller?.role === "admin";
    const isPublic = await publiclyVisible(ctx, listing);
    if (!canManage && !isPublic) return null;
    const landlord = await ctx.db.get(listing.landlordId),
      view = await listingPhotos(ctx, listing);
    const detail: ReturnType<typeof publicListingDetail> &
      Partial<typeof view> = {
      ...publicListingDetail(view),
      ...(canManage ? view : {}),
    };
    return {
      ...detail,
      isPublic,
      canManage,
      landlord: landlord
        ? {
            _id: landlord._id,
            name: landlord.name,
            avatar: (await profileImage(ctx, landlord, "profile")) ?? undefined,
            createdAt: landlord.createdAt,
          }
        : null,
    };
  },
});

export const search = query({
  args: {
    location: v.optional(v.string()),
    moveIn: v.optional(v.number()),
    moveOut: v.optional(v.number()),
    parkingIncluded: v.optional(v.boolean()),
    utilitiesIncluded: v.optional(v.boolean()),
    amenities: v.optional(v.array(v.string())),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    maxPrice: v.optional(v.number()),
    bedrooms: v.optional(v.number()),
    propertyType: v.optional(v.string()),
    petFriendly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let listings = await (
      args.city
        ? ctx.db
            .query("listings")
            .withIndex("by_status_city", (q) =>
              q.eq("status", "active").eq("city", args.city!),
            )
        : ctx.db
            .query("listings")
            .withIndex("by_status", (q) => q.eq("status", "active"))
    ).take(501);

    if (listings.length === 501)
      throw userError("Please narrow your search by city.");
    if (args.location && !args.city) {
      const terms = args.location.toLowerCase().split(/[ ,]+/).filter(Boolean);
      listings = listings.filter((l) =>
        terms.every((term) =>
          `${l.city} ${l.state} ${l.zip} ${l.title}`
            .toLowerCase()
            .includes(term),
        ),
      );
    }
    if (args.city) {
      const cityLower = args.city.toLowerCase();
      listings = listings.filter((l) =>
        l.city.toLowerCase().includes(cityLower),
      );
    }
    if (args.state) {
      const stateLower = args.state.toLowerCase();
      listings = listings.filter((l) => l.state.toLowerCase() === stateLower);
    }
    if (args.maxPrice !== undefined) {
      listings = listings.filter((l) => l.price <= args.maxPrice!);
    }
    if (args.bedrooms !== undefined) {
      listings = listings.filter((l) => l.bedrooms >= args.bedrooms!);
    }
    if (args.propertyType) {
      const typeLower = args.propertyType.toLowerCase();
      listings = listings.filter(
        (l) => l.propertyType.toLowerCase() === typeLower,
      );
    }
    if (args.petFriendly !== undefined) {
      listings = listings.filter((l) => l.petFriendly === args.petFriendly);
    }

    if (args.parkingIncluded)
      listings = listings.filter((l) => l.parkingIncluded);
    if (args.utilitiesIncluded)
      listings = listings.filter((l) => l.utilitiesIncluded);
    if (args.amenities?.length)
      listings = listings.filter((l) =>
        args.amenities!.every((a) => listingAmenities(l).includes(a)),
      );
    if (args.moveIn !== undefined || args.moveOut !== undefined) {
      if (args.moveIn === undefined || args.moveOut === undefined)
        throw userError("Select both stay dates.");
      const start = args.moveIn,
        end = args.moveOut;
      validateStay(start, end);
      const availability = await Promise.all(
        listings.map(async (listing) => {
          if (!isAvailable(listing, [], start, end)) return false;
          const conflict = await ctx.db
            .query("availabilityBlocks")
            .withIndex("by_listing_start", (q) =>
              q.eq("listingId", listing._id).lt("startDate", end),
            )
            .filter((q) => q.gt(q.field("endDate"), start))
            .first();
          return conflict === null;
        }),
      );
      listings = listings.filter((_, index) => availability[index]);
    }
    const visibility = await Promise.all(
      listings.map((listing) => publiclyVisible(ctx, listing)),
    );
    listings = listings.filter((_, index) => visibility[index]);
    const now = Date.now();
    listings.sort((a, b) => {
      const aFeat =
        a.featured && a.featuredUntil && a.featuredUntil > now ? 1 : 0;
      const bFeat =
        b.featured && b.featuredUntil && b.featuredUntil > now ? 1 : 0;
      if (aFeat !== bFeat) return bFeat - aFeat;
      return b.createdAt - a.createdAt;
    });

    return Promise.all(
      listings.map(async (listing) =>
        publicListingDetail(await listingPhotos(ctx, listing)),
      ),
    );
  },
});

export const getByLandlord = query({
  args: { landlordId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const caller = identity
      ? await findActiveUser(ctx, identity.subject)
      : null;
    const canManage =
      caller?._id === args.landlordId || caller?.role === "admin";
    const listings = await (
      canManage
        ? ctx.db
            .query("listings")
            .withIndex("by_landlord", (q) =>
              q.eq("landlordId", args.landlordId),
            )
        : ctx.db
            .query("listings")
            .withIndex("by_landlord_status", (q) =>
              q.eq("landlordId", args.landlordId).eq("status", "active"),
            )
    ).take(101);
    if (listings.length > 100)
      throw new Error(
        "Large portfolios must use the paged owner directory or public owner listings.",
      );
    listings.sort((a, b) => b.createdAt - a.createdAt);
    const visible = canManage
      ? listings
      : (
          await Promise.all(
            listings.map(async (listing) =>
              (await publiclyVisible(ctx, listing)) ? listing : null,
            ),
          )
        ).filter(
          (listing): listing is NonNullable<typeof listing> => listing !== null,
        );
    return Promise.all(
      visible.map(async (listing) =>
        canManage
          ? {
              ...(await listingPhotos(ctx, listing)),
              address: listing.address,
              publication: await ownerReadiness(ctx, listing),
            }
          : {
              ...(await publicListingCard(ctx, listing)),
              amenities: listingAmenities(listing),
              address: "",
              status: "active" as const,
            },
      ),
    );
  },
});

export const getFeatured = query({
  args: {},
  returns: v.array(
    v.object({
      ...publicListingCardValidator.fields,
      address: v.string(),
      landlordId: v.id("users"),
    }),
  ),
  handler: async (ctx) => {
    let mode: "test" | "prod" | null;
    try {
      mode = billingMode();
    } catch {
      mode = null;
    }
    // This six-card showcase samples bounded indexed candidate pools. The full
    // marketplace remains cursor-paged search; this is never an inventory count.
    const promoted = mode
      ? await ctx.db
          .query("listings")
          .withIndex("by_featured_public", (q) =>
            q
              .eq("featuredMode", mode!)
              .eq("featured", true)
              .eq("status", "active")
              .gt("featuredUntil", Date.now()),
          )
          .order("desc")
          .take(60)
      : [];
    const recent = await ctx.db
      .query("listings")
      .withIndex("by_search_newest", (q) => q.eq("status", "active"))
      .order("desc")
      .take(60);
    const paid = [],
      others = [],
      seen = new Set<string>();
    for (const listing of [...promoted, ...recent]) {
      if (seen.has(listing._id)) continue;
      seen.add(listing._id);
      if (others.length === 6 && !(await verifiedFeature(ctx, listing)))
        continue;
      if (!(await publiclyVisible(ctx, listing))) continue;
      const card = {
        ...(await publicListingCard(ctx, listing)),
        address: "",
        landlordId: listing.landlordId,
      };
      if (card.featured) {
        if (paid.length < 6) paid.push(card);
      } else if (others.length < 6) others.push(card);
      if (paid.length === 6) break;
    }
    return [...paid, ...others].slice(0, 6);
  },
});

// Kept for old clients. Unattributed calls must not inflate private/public counters.
export const incrementViews = mutation({
  args: { id: v.id("listings") },
  returns: v.null(),
  handler: async () => null,
});

export const approveListing = mutation({
  args: {
    id: v.id("listings"),
    expectedRevision: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  returns: readinessValidator,
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller || caller.role !== "admin") throw userError("Not authorized");

    const listing = await ctx.db.get(args.id);
    if (!listing) throw userError("Listing not found");

    const landlord = await ctx.db.get(listing.landlordId);
    if (!landlord) throw userError("Landlord not found");

    if (listing.moderationHold)
      throw userError(
        "This listing is under staff review. Contact support before publishing.",
      );
    if (
      args.expectedRevision === undefined ||
      args.expectedRevision !== (listing.revision ?? 0)
    )
      throw userError(
        "The listing revision changed. Review the current revision before deciding.",
      );
    const reviewNote = args.note?.trim() || "Listing content reviewed";
    if (reviewNote.length > 2000)
      throw userError("Review note must be at most 2000 characters.");
    const missing = await contentIssues(ctx, listing);
    if (missing.length) throw userError(missing.join(" "));
    if (listing.propertyGroupId) {
      const p = await ctx.db.get(listing.propertyGroupId);
      if (
        p?.primaryListingId === listing._id &&
        p.locationVersion === listing.propertyLocationVersion &&
        p.locationConfirmedAt !== undefined
      ) {
        await ctx.db.patch(p._id, {
          approvedLocationVersion: p.locationVersion,
        });
        await ctx.scheduler.runAfter(0, internal.units.syncLocation, {
          propertyId: p._id,
          version: p.locationVersion,
          cursor: null,
        });
      }
    }
    const revision = listing.revision ?? 0;
    await ctx.db.insert("listingReviews", {
      listingId: listing._id,
      reviewerId: caller._id,
      revision,
      decision: "approved",
      note: reviewNote,
      createdAt: Date.now(),
    });
    await ctx.db.patch(listing._id, {
      approvalStatus: "approved",
      approvedRevision: revision,
    });
    await audit(ctx, {
      actorId: caller._id,
      action: "listing.approve",
      targetType: "listings",
      targetId: listing._id,
      detail: { revision, note: reviewNote },
    });
    await notify(ctx, {
      userId: listing.landlordId,
      kind: "listing_approved",
      title: "Listing approved",
      body: `“${listing.title}” passed review.`,
      href: "/dashboard/landlord/listings",
      groupKey: `listing-review:${listing._id}`,
    });
    await ctx.scheduler.runAfter(0, internal.emails.sendListingApprovedEmail, {
      ownerId: landlord._id,
      toEmail: landlord.email,
      toName: landlord.name ?? "there",
      listingTitle: listing.title,
      listingId: String(listing._id),
    });
    return reconcileListing(ctx, {
      ...listing,
      approvalStatus: "approved",
      approvedRevision: revision,
    });
  },
});

export const rejectListing = mutation({
  args: {
    id: v.id("listings"),
    expectedRevision: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller || caller.role !== "admin") throw userError("Not authorized");

    const listing = await ctx.db.get(args.id);
    if (!listing) throw userError("Listing not found");

    if (
      args.expectedRevision === undefined ||
      args.expectedRevision !== (listing.revision ?? 0)
    )
      throw userError(
        "The listing revision changed. Review the current revision before deciding.",
      );
    const reviewNote = args.note?.trim() || "Listing content reviewed";
    if (reviewNote.length > 2000)
      throw userError("Review note must be at most 2000 characters.");
    const landlord = await ctx.db.get(listing.landlordId);

    await ctx.db.insert("listingReviews", {
      listingId: listing._id,
      reviewerId: caller._id,
      revision: listing.revision ?? 0,
      decision: "rejected",
      note: reviewNote,
      createdAt: Date.now(),
    });
    await ctx.db.patch(args.id, {
      status: "rejected",
      approvalStatus: "rejected",
      approvedRevision: undefined,
    });
    await syncGeo(ctx, { ...listing, status: "rejected" });
    await audit(ctx, {
      actorId: caller._id,
      action: "listing.reject",
      targetType: "listings",
      targetId: listing._id,
      detail: { revision: listing.revision ?? 0, note: reviewNote },
    });
    // The staff note stays internal, as in the rejection email.
    await notify(ctx, {
      userId: listing.landlordId,
      kind: "listing_rejected",
      title: "Listing needs changes",
      body: `“${listing.title}” was not approved. Review it and submit it again.`,
      href: `/dashboard/landlord/listings/${listing._id}/edit`,
      groupKey: `listing-review:${listing._id}`,
    });

    if (landlord) {
      await ctx.scheduler.runAfter(
        0,
        internal.emails.sendListingRejectedEmail,
        {
          ownerId: landlord._id,
          toEmail: landlord.email,
          toName: landlord.name ?? "there",
          listingTitle: listing.title,
        },
      );
    }
  },
});

export const getAll = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller || caller.role !== "admin") return [];

    const listings = await ctx.db.query("listings").collect();
    listings.sort((a, b) => b.createdAt - a.createdAt);
    return Promise.all(listings.map((listing) => listingPhotos(ctx, listing)));
  },
});

/**
 * Owner tags for search (lib/taxonomy.ts). Self-saving from the listing
 * editor's tag picker. Tags only describe the listing for search, so a change
 * does not send the listing back to review.
 */
export const setTags = mutation({
  args: { id: v.id("listings"), tags: v.array(v.string()) },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw userError("Not authenticated");
    const listing = await ctx.db.get(args.id);
    if (!listing) throw userError("Listing not found");
    const caller = await findActiveUser(ctx, identity.subject);
    if (!caller) throw userError("User not found");
    if (caller.role !== "admin" && caller._id !== listing.landlordId)
      throw userError("Not authorized to edit this listing");
    if (args.tags.length > MAX_LISTING_TAGS * 2)
      throw userError(`Choose at most ${MAX_LISTING_TAGS} tags.`);
    const wanted = [...new Set(args.tags.map((t) => t.trim().toLowerCase()))];
    if (wanted.some((id) => !TAG_BY_ID[id]))
      throw userError("Choose tags from the list.");
    if (wanted.length > MAX_LISTING_TAGS)
      throw userError(`Choose at most ${MAX_LISTING_TAGS} tags.`);
    const tags = Object.keys(TAG_BY_ID).filter((id) => wanted.includes(id));
    const next = { ...listing, tags };
    await ctx.db.patch(listing._id, {
      tags,
      searchText: listingSearchText(next),
    });
    return tags;
  },
});

/** Removes saved-listing rows of a deleted listing, one batch per run. */
export const deleteSavedForListing = internalMutation({
  args: { listingId: v.id("listings") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await deleteSavedBatch(ctx, args.listingId);
    return null;
  },
});

/**
 * Bounded backfill of `searchText` for listings created before it existed.
 * Run once after deploying: `npx convex run listings:backfillSearchText`.
 * Each run patches one page and schedules the next; when it finishes it marks
 * the `searchTextV1` migration complete, which switches free-text search to
 * the `search_text` index.
 */
export const backfillSearchText = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    let migration = await ctx.db
      .query("dataMigrations")
      .withIndex("by_name", (q) => q.eq("name", SEARCH_TEXT_MIGRATION))
      .unique();
    if (migration?.complete) return null;
    if (!migration) {
      const id = await ctx.db.insert("dataMigrations", {
        name: SEARCH_TEXT_MIGRATION,
        cursor: null,
        complete: false,
      });
      migration = (await ctx.db.get(id))!;
    }
    const result = await ctx.db
      .query("listings")
      .paginate({ numItems: 100, cursor: migration.cursor });
    for (const listing of result.page) {
      const searchText = listingSearchText(listing);
      if (listing.searchText !== searchText)
        await ctx.db.patch(listing._id, { searchText });
    }
    await ctx.db.patch(migration._id, {
      cursor: result.continueCursor,
      complete: result.isDone,
    });
    if (!result.isDone)
      await ctx.scheduler.runAfter(0, internal.listings.backfillSearchText, {});
    return null;
  },
});
