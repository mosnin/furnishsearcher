import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server";
import { v } from "convex/values";
import {
  publicListingCard,
  publicListingCardValidator,
} from "./lib/publicListingCard";
import { query } from "./_generated/server";
import { isActiveDoc } from "./lib/auth";
import { publiclyVisible } from "./lib/publication";
export const list = query({
  args: { landlordId: v.id("users"), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(publicListingCardValidator),
  handler: async (ctx, args) => {
    const owner = await ctx.db.get(args.landlordId);
    if (!owner || owner.role !== "landlord" || !(await isActiveDoc(ctx, owner)))
      return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db
      .query("listings")
      .withIndex("by_owner_public_created", (q) =>
        q.eq("landlordId", owner._id).eq("status", "active"),
      )
      .order("desc")
      .paginate({
        ...args.paginationOpts,
        numItems: Math.max(1, Math.min(10, args.paginationOpts.numItems)),
      });
    const page = [];
    for (const listing of result.page) {
      // Identical visibility for anonymous visitors, the owner and staff.
      if (!(await publiclyVisible(ctx, listing))) continue;
      page.push(await publicListingCard(ctx, listing));
    }
    return { ...result, page };
  },
});

/**
 * One page of publicly visible listings for `app/sitemap.ts`, newest first.
 * Returns only the route id and the creation time, the same values any visitor
 * can read from a public listing page. Bounded to 200 rows per page; the sitemap
 * caps the number of pages it walks.
 */
export const sitemap = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(
    v.object({ id: v.id("listings"), createdAt: v.number() }),
  ),
  handler: async (ctx, args) => {
    const result = await ctx.db
      .query("listings")
      .withIndex("by_search_newest", (q) => q.eq("status", "active"))
      .order("desc")
      .paginate({
        ...args.paginationOpts,
        numItems: Math.max(1, Math.min(200, args.paginationOpts.numItems)),
      });
    const page = [];
    for (const listing of result.page)
      if (await publiclyVisible(ctx, listing))
        page.push({ id: listing._id, createdAt: listing.createdAt });
    return { ...result, page };
  },
});
