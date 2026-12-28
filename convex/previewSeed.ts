import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import type { Id, Doc } from "./_generated/dataModel";
import { buildSearchText } from "../lib/taxonomy";
import { userSearchText } from "./lib/userSearch";
import { globePreview } from "./lib/globePreview";
import fixtures from "./demoSeedData.json";
import catalog from "../vercel-preview/public-demo.json";

// One-time setup for the isolated, empty preview. Called from the deployment
// CLI with the three presenter's verified Clerk subjects, never from the web.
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
      throw new Error("An empty Globe preview is required");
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
