import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { getCurrentUser, requireUser } from "./lib/auth";
import { cleanString, intentValidator, matchesIntentFilters, tagOverlap } from "./listings";
import { sanitizeIntent, type SearchIntent } from "../lib/intent";

const MAX_PER_USER = 25;

/** Stored fields derived from an (untrusted) intent object. */
function storedFromIntent(input: Partial<SearchIntent>) {
  const i = sanitizeIntent(input);
  return {
    q: i.raw || undefined,
    city: i.city,
    state: i.state,
    propertyType: i.propertyType,
    tags: i.tags,
    minPrice: i.minPrice,
    maxPrice: i.maxPrice,
    bedrooms: i.bedrooms,
    petFriendly: i.petFriendly,
  };
}

/** Rebuild the intent a saved search represents (structured fields only). */
export function intentFromSaved(s: Doc<"savedSearches">): SearchIntent {
  return sanitizeIntent({
    raw: s.q ?? "",
    text: "",
    city: s.city,
    state: s.state,
    propertyType: s.propertyType as SearchIntent["propertyType"],
    tags: s.tags ?? [],
    minPrice: s.minPrice,
    maxPrice: s.maxPrice,
    bedrooms: s.bedrooms,
    petFriendly: s.petFriendly,
  });
}

/**
 * Alert semantics: the same hard filters as search; when the saved search
 * has tags, at least one must match (tags rank in search, so alerts require
 * some overlap to avoid noise).
 */
export function savedSearchMatches(s: Doc<"savedSearches">, listing: Doc<"listings">) {
  const intent = intentFromSaved(s);
  if (!matchesIntentFilters(listing, intent)) return false;
  if (intent.tags.length && tagOverlap(listing, intent.tags) === 0) return false;
  return true;
}

export const save = mutation({
  args: { name: v.string(), intent: intentValidator, emailAlerts: v.optional(v.boolean()) },
  handler: async (ctx, { name, intent, emailAlerts }) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db
      .query("savedSearches")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .take(MAX_PER_USER);
    if (existing.length >= MAX_PER_USER) throw new Error(`You can keep up to ${MAX_PER_USER} saved searches`);
    return await ctx.db.insert("savedSearches", {
      userId: user._id,
      name: cleanString(name, "Name", 80, { required: true })!,
      ...storedFromIntent(intent as Partial<SearchIntent>),
      emailAlerts: emailAlerts ?? false,
      createdAt: Date.now(),
    });
  },
});

async function requireOwn(ctx: Parameters<typeof requireUser>[0], id: Doc<"savedSearches">["_id"]) {
  const user = await requireUser(ctx);
  const row = await ctx.db.get(id);
  if (!row || row.userId !== user._id) throw new Error("Saved search not found");
  return row;
}

export const remove = mutation({
  args: { id: v.id("savedSearches") },
  handler: async (ctx, { id }) => {
    await requireOwn(ctx, id);
    await ctx.db.delete(id);
    return null;
  },
});

export const updateSavedSearch = mutation({
  args: {
    id: v.id("savedSearches"),
    name: v.optional(v.string()),
    intent: v.optional(intentValidator),
    emailAlerts: v.optional(v.boolean()),
  },
  handler: async (ctx, { id, name, intent, emailAlerts }) => {
    await requireOwn(ctx, id);
    const patch: Partial<Doc<"savedSearches">> = {};
    if (name !== undefined) patch.name = cleanString(name, "Name", 80, { required: true })!;
    if (intent !== undefined) Object.assign(patch, storedFromIntent(intent as Partial<SearchIntent>));
    if (emailAlerts !== undefined) patch.emailAlerts = emailAlerts;
    await ctx.db.patch(id, patch);
    return null;
  },
});

export const toggleEmailAlerts = mutation({
  args: { id: v.id("savedSearches"), enabled: v.boolean() },
  handler: async (ctx, { id, enabled }) => {
    await requireOwn(ctx, id);
    await ctx.db.patch(id, { emailAlerts: enabled });
    return null;
  },
});

/** Caller's saved searches, newest first, with the reconstructed intent. */
export const getMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("savedSearches")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(MAX_PER_USER);
    return rows.map((s) => ({ ...s, intent: intentFromSaved(s) }));
  },
});

// ---------------------------------------------------------------------------
// Internal: alert matching (paged so it stays bounded as the table grows)
// ---------------------------------------------------------------------------

export const alertMatchesPage = internalQuery({
  args: { listingId: v.id("listings"), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { listingId, paginationOpts }) => {
    const listing = await ctx.db.get(listingId);
    if (!listing || listing.status !== "active") {
      return { matches: [], isDone: true, continueCursor: "" };
    }
    const res = await ctx.db
      .query("savedSearches")
      .withIndex("by_alerts", (q) => q.eq("emailAlerts", true))
      .paginate(paginationOpts);
    const matches: { savedSearchId: Doc<"savedSearches">["_id"]; userId: Doc<"users">["_id"]; name: string; email: string; firstName: string }[] = [];
    for (const s of res.page) {
      if (s.userId === listing.landlordId) continue;
      if (!savedSearchMatches(s, listing)) continue;
      const user = await ctx.db.get(s.userId);
      if (!user || user.suspended || user.emailNotifications === false || !user.email) continue;
      matches.push({
        savedSearchId: s._id,
        userId: user._id,
        name: s.name,
        email: user.email,
        firstName: user.firstName || user.name.split(" ")[0] || "there",
      });
    }
    return { matches, isDone: res.isDone, continueCursor: res.continueCursor };
  },
});

export const markAlerted = internalMutation({
  args: { ids: v.array(v.id("savedSearches")) },
  handler: async (ctx, { ids }) => {
    const now = Date.now();
    for (const id of ids.slice(0, 500)) {
      const row = await ctx.db.get(id);
      if (row) await ctx.db.patch(id, { lastAlertedAt: now });
    }
  },
});
