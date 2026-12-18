import { v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { getCurrentUser } from "./lib/auth";
import { utcDay } from "./listings";

/**
 * Market insights are computed over at most MARKET_SAMPLE active listings
 * (newest first). Above that size, numbers are an approximation of the most
 * recent inventory; getPlatformStats reports `approximate: true` when capped.
 */
// 500 keeps reads under the 8 MiB per-query budget even with long descriptions + searchText.
const MARKET_SAMPLE = 500;
const DAY = 24 * 60 * 60 * 1000;

async function activeSample(ctx: QueryCtx) {
  return await ctx.db
    .query("listings")
    .withIndex("by_status_created", (q) => q.eq("status", "active"))
    .order("desc")
    .take(MARKET_SAMPLE);
}

export const getPricesByCity = query({
  args: {},
  handler: async (ctx) => {
    const rows = await activeSample(ctx);
    const map = new Map<string, { city: string; state: string; total: number; count: number }>();
    for (const l of rows) {
      const key = `${l.city.toLowerCase()}|${l.state.toLowerCase()}`;
      const e = map.get(key) ?? { city: l.city, state: l.state, total: 0, count: 0 };
      e.total += l.price;
      e.count += 1;
      map.set(key, e);
    }
    return [...map.values()]
      .map((e) => ({ city: e.city, state: e.state, avgPrice: Math.round(e.total / e.count), count: e.count }))
      .sort((a, b) => b.avgPrice - a.avgPrice);
  },
});

export const getPlatformStats = query({
  args: {},
  handler: async (ctx) => {
    const rows = await activeSample(ctx);
    const n = rows.length;
    return {
      totalListings: n,
      totalLandlords: new Set(rows.map((l) => l.landlordId)).size,
      avgPrice: n ? Math.round(rows.reduce((s, l) => s + l.price, 0) / n) : 0,
      cities: new Set(rows.map((l) => `${l.city.toLowerCase()}|${l.state.toLowerCase()}`)).size,
      approximate: n >= MARKET_SAMPLE,
    };
  },
});

export const getPropertyTypeDistribution = query({
  args: {},
  handler: async (ctx) => {
    const rows = await activeSample(ctx);
    const m = new Map<string, number>();
    for (const l of rows) m.set(l.propertyType || "Other", (m.get(l.propertyType || "Other") ?? 0) + 1);
    return [...m.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
  },
});

export const getTopAmenities = query({
  args: {},
  handler: async (ctx) => {
    const rows = await activeSample(ctx);
    const m = new Map<string, number>();
    for (const l of rows) for (const a of l.amenities) m.set(a, (m.get(a) ?? 0) + 1);
    return [...m.entries()]
      .map(([amenity, count]) => ({ amenity, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  },
});

// ---------------------------------------------------------------------------
// Host analytics: caller's own listings only. Every number comes from stored
// rows (listingViews, conversations, savedListings, bookings); nothing is
// synthesized.
// ---------------------------------------------------------------------------

// Read budget per call: 40 listings x (<=91 view rows + <=100 saves + <=100 bookings)
// + <=1000 conversations, comfortably under Convex per-query read limits.
const HOST_LISTING_CAP = 40;
const PER_LISTING_CAP = 100;
const COUNT_CAP = 1000;

type BookingStatus = Doc<"bookings">["status"];

async function hostData(ctx: QueryCtx, days: number) {
  const user = await getCurrentUser(ctx);
  if (!user) return null;
  const span = Math.min(90, Math.max(1, Math.floor(days)));
  const now = Date.now();
  const since = now - (span - 1) * DAY;
  const sinceDay = utcDay(since);

  const listings = await ctx.db
    .query("listings")
    .withIndex("by_landlord", (q) => q.eq("landlordId", user._id))
    .order("desc")
    .take(HOST_LISTING_CAP);

  const conversations = await ctx.db
    .query("conversations")
    .withIndex("by_landlord", (q) => q.eq("landlordId", user._id))
    .order("desc")
    .take(COUNT_CAP);
  const inquiriesByListing = new Map<string, { total: number; inRange: number }>();
  for (const c of conversations) {
    const e = inquiriesByListing.get(c.listingId) ?? { total: 0, inRange: 0 };
    e.total++;
    if (c._creationTime >= since) e.inRange++;
    inquiriesByListing.set(c.listingId, e);
  }

  const viewsByDay = new Map<string, number>();
  let capped = conversations.length >= COUNT_CAP;
  const perListing = await Promise.all(
    listings.map(async (l) => {
      const views = await ctx.db
        .query("listingViews")
        .withIndex("by_listing_day", (q) => q.eq("listingId", l._id).gte("day", sinceDay))
        .take(span + 1);
      let rangeViews = 0;
      for (const r of views) {
        rangeViews += r.count;
        viewsByDay.set(r.day, (viewsByDay.get(r.day) ?? 0) + r.count);
      }
      const saves = (
        await ctx.db
          .query("savedListings")
          .withIndex("by_listing", (q) => q.eq("listingId", l._id))
          .take(PER_LISTING_CAP)
      ).length;
      const bookings = await ctx.db
        .query("bookings")
        .withIndex("by_listing", (q) => q.eq("listingId", l._id))
        .take(PER_LISTING_CAP);
      if (saves >= PER_LISTING_CAP || bookings.length >= PER_LISTING_CAP) capped = true;
      const byStatus: Partial<Record<BookingStatus, number>> = {};
      for (const b of bookings) byStatus[b.status] = (byStatus[b.status] ?? 0) + 1;
      const inq = inquiriesByListing.get(l._id) ?? { total: 0, inRange: 0 };
      return {
        _id: l._id,
        title: l.title,
        status: l.status,
        price: l.price,
        createdAt: l.createdAt,
        views: rangeViews,
        inquiries: inq.total,
        inquiriesInRange: inq.inRange,
        saves,
        bookings: byStatus,
      };
    })
  );

  const series: { day: string; views: number }[] = [];
  for (let i = 0; i < span; i++) {
    const day = utcDay(since + i * DAY);
    series.push({ day, views: viewsByDay.get(day) ?? 0 });
  }
  return { listings, perListing, series, span, capped };
}

/** Totals for the caller's listings over the last `days` (1..90, default 30). */
export const getListingStats = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, { days }) => {
    const d = await hostData(ctx, days ?? 30);
    if (!d) return null;
    const bookings: Partial<Record<BookingStatus, number>> = {};
    for (const p of d.perListing)
      for (const [s, n] of Object.entries(p.bookings)) bookings[s as BookingStatus] = (bookings[s as BookingStatus] ?? 0) + (n ?? 0);
    const n = d.listings.length;
    return {
      days: d.span,
      totalListings: n,
      activeListings: d.listings.filter((l) => l.status === "active").length,
      pendingListings: d.listings.filter((l) => l.status === "pending").length,
      views: d.perListing.reduce((s, p) => s + p.views, 0),
      inquiries: d.perListing.reduce((s, p) => s + p.inquiries, 0),
      inquiriesInRange: d.perListing.reduce((s, p) => s + p.inquiriesInRange, 0),
      saves: d.perListing.reduce((s, p) => s + p.saves, 0),
      avgPrice: n ? Math.round(d.listings.reduce((s, l) => s + l.price, 0) / n) : 0,
      bookings,
      viewsByDay: d.series,
      approximate: n >= HOST_LISTING_CAP || d.capped,
    };
  },
});

/** Per-listing breakdown for the caller's listings, most viewed first. */
export const getListingPerformance = query({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, { days }) => {
    const d = await hostData(ctx, days ?? 30);
    if (!d) return [];
    return d.perListing.sort((a, b) => b.views - a.views);
  },
});
