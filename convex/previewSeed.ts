import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { Id, Doc } from "./_generated/dataModel";
import { buildSearchText } from "../lib/taxonomy";
import { normalizeCity, normalizeState } from "../lib/locations";
import { userSearchText } from "./lib/userSearch";
import { globePreview } from "./lib/globePreview";
import fixtures from "./demoSeedData.json";
import destinations from "./previewDestinations.json";
import catalog from "../vercel-preview/public-demo.json";

// One-time setup for the isolated, empty preview. Called from the deployment
// CLI with the three presenters’ Better Auth user IDs, never from the web.
const account = v.object({
  authUserId: v.string(),
  email: v.string(),
  name: v.string(),
});
export const setup = internalMutation({
  args: { owner: account, traveler: account, staff: account },
  handler: async (ctx, { owner, traveler, staff }) => {
    if (
      !globePreview ||
      (await ctx.db.query("users").first()) ||
      (await ctx.db.query("listings").first())
    ) {
      throw new Error("An empty Getaway preview is required");
    }
    if (new Set([owner, traveler, staff].map((x) => x.authUserId)).size !== 3)
      throw new Error("Use three separate accounts");
    const insert = (person: typeof owner, role: Doc<"users">["role"]) =>
      ctx.db.insert("users", {
        ...person,
        displayName: person.name,
        searchText: userSearchText(person),
        role,
        createdAt: Date.now(),
        accountTypePending: false,
        messageEmailsEnabled: false,
        housingLeadEmailsEnabled: false,
      });
    const landlordId = await insert(owner, "landlord");
    const tenantId = await insert(traveler, "tenant");
    await insert(staff, "admin");
    const ids = new Map<string, Id<"listings">>();
    const groups = new Map<string, Id<"properties">>();
    for (const row of fixtures.listings) {
      const { _id, _creationTime, propertyGroupId, parentListingId, ...rest } =
        row;
      const item = catalog.listings.find((x) => x._id === _id)!;
      const listing = {
        ...rest,
        landlordId,
        title: item.title,
        unitName: item.unitName,
        unitNameKey: item.unitName.toLowerCase(),
        description: item.description,
        details: item.details,
        photos: item.photos,
        photoAssets: item.photos.map((legacyUrl, i) => ({
          legacyUrl,
          caption: item.photoCaptions[i],
        })),
      } as Omit<Doc<"listings">, "_creationTime" | "_id">;
      ids.set(
        _id,
        await ctx.db.insert("listings", {
          ...listing,
          searchText: buildSearchText(listing),
        }),
      );
    }
    for (const { _id, _creationTime, ...row } of fixtures.properties) {
      groups.set(
        _id,
        await ctx.db.insert("properties", {
          ...row,
          ownerId: landlordId,
          primaryListingId: ids.get(row.primaryListingId)!,
        }),
      );
    }
    for (const row of fixtures.listings) {
      await ctx.db.patch(ids.get(row._id)!, {
        propertyGroupId: groups.get(row.propertyGroupId),
        parentListingId: row.parentListingId
          ? ids.get(row.parentListingId)
          : undefined,
      });
    }
    await addDestinations(ctx, landlordId, true);
    const chosen = catalog.listings.find(
      (l) => l.title === "Austin Lakeside Retreat",
    );
    if (chosen)
      await ctx.db.insert("savedListings", {
        tenantId,
        listingId: ids.get(chosen._id)!,
        savedAt: Date.now(),
      });
    return {
      landlordId,
      ids: Object.fromEntries(ids),
      groups: Object.fromEntries(groups),
    };
  },
});

// Refresh only the original, unedited stock galleries in an existing preview.
// Private uploads, modified listings and every non-preview environment are excluded.
export const refreshGalleries = internalMutation({
  args: { apply: v.boolean() },
  handler: async (ctx, { apply }) => {
    if (!globePreview) throw new Error("An isolated preview is required.");
    let matched = 0;
    for (const item of catalog.listings) {
      const row = await ctx.db.query("listings")
        .withIndex("by_publicId", q => q.eq("publicId", item.publicId)).unique();
      if (!row || row.title !== item.title || row.createdAt !== item.createdAt) continue;
      const original = fixtures.listings.find(sample => sample._id === item._id);
      if (!original || JSON.stringify(row.photos) !== JSON.stringify(original.photos)) continue;
      if (row.photoAssets && (row.photoAssets.length !== row.photos.length ||
        row.photoAssets.some((p, i) => p.storageId || p.legacyUrl !== row.photos[i]))) continue;
      matched++;
      if (apply) await ctx.db.patch(row._id, {
        photos: item.photos,
        photoAssets: item.photos.map((legacyUrl, i) => ({ legacyUrl, caption: item.photoCaptions[i] })),
      });
    }
    return { matched, updated: apply ? matched : 0 };
  },
});

// Insert the extra preview inventory only into the sample owner's catalog.
// Repeated runs leave existing homes, owner edits and uploads untouched.
async function addDestinations(ctx: MutationCtx, landlordId: Id<"users">, apply: boolean) {
  if (!globePreview) throw new Error("An isolated preview is required.");
  let missing = 0;
  for (const [i, item] of destinations.entries()) {
    const current = await ctx.db.query("listings")
      .withIndex("by_publicId", q => q.eq("publicId", item.publicId)).unique();
    if (current) continue;
    missing++;
    if (!apply) continue;
    const { area, extras, ...home } = item;
    const createdAt = 1793313800000 + i * 1000;
    const place = {
      city: home.city, state: home.state, zip: home.zip,
      address: area + " · " + home.publicId,
      mapLatitude: home.mapLatitude, mapLongitude: home.mapLongitude,
      locationConfirmedAt: createdAt,
    };
    const amenities = ["WiFi", "Dedicated Workspace", "Washer/Dryer", "Kitchen",
      "Parking", "Utilities Included", home.state === "OR" ? "Heating" : "Air Conditioning", ...extras];
    const listing: Omit<Doc<"listings">, "_id" | "_creationTime"> = {
      ...home, ...place, amenities, createdAt, landlordId,
      unitName: "Entire home", unitNameKey: "entire home",
      searchCity: normalizeCity(home.city), searchState: normalizeState(home.state),
      searchText: buildSearchText({ ...home, amenities }),
      photoAssets: home.photos.map((legacyUrl, index) => ({ legacyUrl, caption: home.title + " · " + (index + 1) })),
      propertyLocationVersion: 1, locationGeneration: 1, revision: 1,
      approvedRevision: 1, approvalStatus: "approved", publicationRequested: true,
      status: "active", firstPublishedAt: createdAt, independentSpaceConfirmedAt: createdAt,
      utilitiesIncluded: true, parkingIncluded: true, availableFrom: 1790812800000,
      maxOccupancy: home.bedrooms * 2, minStay: 1, views: 0,
      details: {
        rooms: Array.from({ length: home.bedrooms }, (_, index) => ({
          name: "Bedroom " + (index + 1), beds: index ? "Queen bed" : "King bed",
        })),
        facilities: [], fees: [], smoking: "prohibited",
        rules: (home.petFriendly ? "Pets welcome." : "No pets.") + " No smoking.",
      },
    };
    const primaryListingId = await ctx.db.insert("listings", listing);
    const propertyGroupId = await ctx.db.insert("properties", {
      ...place, createdAt, ownerId: landlordId, primaryListingId, unitCount: 1,
      locationVersion: 1, approvedLocationVersion: 1, setupCompletedAt: createdAt,
    });
    await ctx.db.patch(primaryListingId, { propertyGroupId });
  }
  return { missing, added: apply ? missing : 0 };
}

export const extendDestinations = internalMutation({
  args: { apply: v.boolean() },
  handler: async (ctx, { apply }) => {
    if (!globePreview) throw new Error("An isolated preview is required.");
    const anchor = catalog.listings[0];
    const original = await ctx.db.query("listings")
      .withIndex("by_publicId", q => q.eq("publicId", anchor.publicId)).unique();
    if (!original || original.createdAt !== anchor.createdAt || original.title !== anchor.title)
      throw new Error("The original sample catalog is required.");
    return addDestinations(ctx, original.landlordId, apply);
  },
});
