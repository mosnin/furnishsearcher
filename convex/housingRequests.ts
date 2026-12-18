import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query } from "./_generated/server";
import { requireUser, getCurrentUser } from "./lib/auth";
import { rateLimit } from "./lib/rateLimit";
import { checkNumber, cleanString } from "./listings";
import { normalizeState } from "../lib/taxonomy";

const DAY = 24 * 60 * 60 * 1000;
const MAX_OPEN_PER_USER = 5;

export const create = mutation({
  args: {
    city: v.string(),
    state: v.string(),
    moveInDate: v.number(),
    duration: v.number(),
    maxBudget: v.number(),
    bedrooms: v.number(),
    petFriendly: v.boolean(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const city = cleanString(args.city, "City", 80, { required: true })!;
    const state = normalizeState(args.state);
    if (!state) throw new Error("State must be a US state name or two-letter code");
    const now = Date.now();
    if (!Number.isFinite(args.moveInDate) || args.moveInDate < now - 2 * DAY || args.moveInDate > now + 2 * 365 * DAY) {
      throw new Error("Move-in date must be within the next two years");
    }
    const duration = checkNumber(args.duration, "Duration (months)", 1, 24, { integer: true });
    const maxBudget = checkNumber(args.maxBudget, "Budget", 100, 100000);
    const bedrooms = checkNumber(args.bedrooms, "Bedrooms", 0, 10, { integer: true });
    const description = cleanString(args.description, "Description", 1000) ?? "";

    // Count open requests across ALL of the caller's rows (a take(50) window over
    // all statuses let users with many closed requests exceed the cap).
    const open = await ctx.db
      .query("housingRequests")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .filter((q) => q.eq(q.field("status"), "open"))
      .take(MAX_OPEN_PER_USER);
    if (open.length >= MAX_OPEN_PER_USER) {
      throw new Error(`You can have at most ${MAX_OPEN_PER_USER} open requests`);
    }
    await rateLimit(ctx, `housing_request:${user._id}`, 10, DAY);

    return await ctx.db.insert("housingRequests", {
      userId: user._id,
      city,
      state,
      moveInDate: args.moveInDate,
      duration,
      maxBudget,
      bedrooms,
      petFriendly: args.petFriendly,
      description,
      status: "open",
      createdAt: now,
    });
  },
});

/** Close (or mark fulfilled) one of the caller's requests. */
export const close = mutation({
  args: { id: v.id("housingRequests"), fulfilled: v.optional(v.boolean()) },
  handler: async (ctx, { id, fulfilled }) => {
    const user = await requireUser(ctx);
    const req = await ctx.db.get(id);
    if (!req) throw new Error("Request not found");
    if (req.userId !== user._id && user.role !== "admin") throw new Error("Not authorized");
    await ctx.db.patch(id, { status: fulfilled ? "fulfilled" : "closed" });
    return null;
  },
});

export const getMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    return await ctx.db
      .query("housingRequests")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(50);
  },
});

/**
 * Open requests for hosts and admins. Paginated, optional state/city filter.
 * Requester is shown by first name and their request city only.
 */
export const getOpen = query({
  args: {
    paginationOpts: paginationOptsValidator,
    state: v.optional(v.string()),
    city: v.optional(v.string()),
  },
  handler: async (ctx, { paginationOpts, state, city }) => {
    const user = await requireUser(ctx);
    if (user.role !== "landlord" && user.role !== "admin") throw new Error("Hosts only");
    const st = state ? normalizeState(state) : undefined;
    const c = city?.trim().slice(0, 80);

    const res =
      c && st
        ? await ctx.db
            .query("housingRequests")
            .withIndex("by_city_state", (q) => q.eq("city", c).eq("state", st))
            .order("desc")
            .filter((q) => q.eq(q.field("status"), "open"))
            .paginate(paginationOpts)
        : await ctx.db
            .query("housingRequests")
            .withIndex("by_status", (q) => q.eq("status", "open"))
            .order("desc")
            .filter((q) => {
              if (st && c) return q.and(q.eq(q.field("state"), st), q.eq(q.field("city"), c));
              if (st) return q.eq(q.field("state"), st);
              if (c) return q.eq(q.field("city"), c);
              return true;
            })
            .paginate(paginationOpts);

    const page = await Promise.all(
      res.page.map(async (r) => {
        const u = await ctx.db.get(r.userId);
        return {
          _id: r._id,
          city: r.city,
          state: r.state,
          moveInDate: r.moveInDate,
          duration: r.duration,
          maxBudget: r.maxBudget,
          bedrooms: r.bedrooms,
          petFriendly: r.petFriendly,
          description: r.description,
          createdAt: r.createdAt,
          requester: { firstName: u ? u.firstName || u.name.split(" ")[0] || "Member" : "Member", city: r.city },
        };
      })
    );
    return { ...res, page };
  },
});
