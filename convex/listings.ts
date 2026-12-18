import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { audit, getCurrentUser, isAdmin, publicUser, requireAdmin, requireListingOwner, requireUser } from "./lib/auth";
import { notify } from "./lib/notify";
import { rateLimit } from "./lib/rateLimit";
import {
  PROPERTY_TYPES,
  buildSearchText,
  deriveSystemTags,
  normalizeState,
  sanitizeTags,
  tagLabel,
} from "../lib/taxonomy";
import { parseIntent, sanitizeIntent, type SearchIntent } from "../lib/intent";
import { canonicalCity } from "../lib/cities";

// ---------------------------------------------------------------------------
// Validation helpers (exported for reuse by sibling modules)
// ---------------------------------------------------------------------------

/** Trim and length-check a string. Returns undefined for empty optional input. */
export function cleanString(
  value: string | undefined,
  field: string,
  max: number,
  opts: { required?: boolean; min?: number } = {}
): string | undefined {
  if (value === undefined) {
    if (opts.required) throw new Error(`${field} is required`);
    return undefined;
  }
  const s = value.trim();
  if (!s) {
    if (opts.required) throw new Error(`${field} is required`);
    return undefined;
  }
  if (s.length > max) throw new Error(`${field} must be at most ${max} characters`);
  if (opts.min !== undefined && s.length < opts.min) throw new Error(`${field} must be at least ${opts.min} characters`);
  return s;
}

export function checkNumber(
  value: number,
  field: string,
  min: number,
  max: number,
  opts: { integer?: boolean } = {}
): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${field} must be between ${min} and ${max}`);
  }
  if (opts.integer && !Number.isInteger(value)) throw new Error(`${field} must be a whole number`);
  return value;
}

/**
 * Accepts an https URL or a Convex storage ID. Storage IDs are resolved to
 * their serving URL so documents always hold displayable URLs.
 */
const IMAGE_HOSTS = ["images.unsplash.com", "img.clerk.com", "image.mux.com", "imagedelivery.net"];
const IMAGE_HOST_SUFFIXES = [".convex.cloud", ".convex.site", ".r2.dev"];
function isAllowedImageHost(host: string) {
  return IMAGE_HOSTS.includes(host) || IMAGE_HOST_SUFFIXES.some((sfx) => host.endsWith(sfx));
}

export async function resolvePhoto(ctx: MutationCtx, raw: string, field = "photo"): Promise<string> {
  const s = raw.trim();
  if (!s) throw new Error(`${field} is empty`);
  if (s.length > 2048) throw new Error(`${field} is too long`);
  if (/^https:\/\/[^\s"'<>]+$/i.test(s)) {
    // Only hosts next/image is configured for (next.config.ts remotePatterns);
    // any other host would render as a broken image or crash in dev.
    let host = "";
    try {
      host = new URL(s).hostname.toLowerCase();
    } catch {
      throw new Error(`${field} is not a valid URL`);
    }
    if (!isAllowedImageHost(host)) throw new Error(`${field} must be uploaded, or hosted on an allowed image host`);
    return s;
  }
  const storageId = ctx.db.system.normalizeId("_storage", s);
  if (storageId) {
    const url = await ctx.storage.getUrl(storageId);
    if (url) return url;
  }
  throw new Error(`${field} must be an uploaded file or an https URL`);
}

function canonicalPropertyType(input: string): string {
  const s = input.trim().toLowerCase();
  const match = PROPERTY_TYPES.find((t) => t.toLowerCase() === s);
  if (!match) throw new Error(`propertyType must be one of: ${PROPERTY_TYPES.join(", ")}`);
  return match;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_CANDIDATES = 300;

// ---------------------------------------------------------------------------
// Projections
// ---------------------------------------------------------------------------

export function isFeaturedNow(l: Doc<"listings">, now = Date.now()) {
  return Boolean(l.featured && l.featuredUntil !== undefined && l.featuredUntil > now);
}

function coarse(n: number | undefined) {
  return n === undefined ? undefined : Math.round(n * 100) / 100;
}

/** Public card shape used by search, featured, saved and host pages. */
export function listingCard(l: Doc<"listings">, now = Date.now()) {
  return {
    _id: l._id,
    title: l.title,
    city: l.city,
    state: l.state,
    price: l.price,
    bedrooms: l.bedrooms,
    bathrooms: l.bathrooms,
    propertyType: l.propertyType,
    photos: l.photos.slice(0, 5),
    petFriendly: l.petFriendly,
    utilitiesIncluded: l.utilitiesIncluded,
    parkingIncluded: l.parkingIncluded,
    tags: l.tags ?? [],
    featured: isFeaturedNow(l, now),
    // Public coordinates are coarsened (~1 km) so the map pin cannot reveal the
    // street address, which is reserved for the host, admins and booked guests.
    lat: coarse(l.lat),
    lng: coarse(l.lng),
    ratingAvg: l.ratingAvg,
    ratingCount: l.ratingCount ?? 0,
    minStay: l.minStay,
    availableFrom: l.availableFrom,
  };
}
export type ListingCard = ReturnType<typeof listingCard>;

/** Full public detail: everything except address, check-in instructions and moderation internals. */
function publicDetail(l: Doc<"listings">, now = Date.now()) {
  return {
    ...listingCard(l, now),
    photos: l.photos,
    description: l.description,
    zip: l.zip,
    amenities: l.amenities,
    status: l.status,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
    landlordId: l.landlordId,
    maxGuests: l.maxGuests,
    maxStay: l.maxStay,
    securityDeposit: l.securityDeposit,
    cleaningFee: l.cleaningFee,
    cancellationPolicy: l.cancellationPolicy,
    houseRules: l.houseRules,
  };
}

/** Host stats derived from the host's active listings (bounded). */
export async function hostStats(ctx: QueryCtx, landlordId: Id<"users">) {
  const active = await ctx.db
    .query("listings")
    .withIndex("by_landlord_status", (q) => q.eq("landlordId", landlordId).eq("status", "active"))
    .take(200);
  let ratingSum = 0;
  let ratingCount = 0;
  for (const l of active) {
    if (l.ratingAvg !== undefined && l.ratingCount) {
      ratingSum += l.ratingAvg * l.ratingCount;
      ratingCount += l.ratingCount;
    }
  }
  return {
    activeListingCount: active.length,
    reviewCount: ratingCount,
    reviewAvg: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 100) / 100 : null,
  };
}

// ---------------------------------------------------------------------------
// Input normalization for create/update
// ---------------------------------------------------------------------------

const cancellationPolicy = v.union(v.literal("flexible"), v.literal("moderate"), v.literal("strict"));

const editableFields = {
  title: v.string(),
  description: v.string(),
  city: v.string(),
  state: v.string(),
  zip: v.string(),
  address: v.string(),
  price: v.number(),
  bedrooms: v.number(),
  bathrooms: v.number(),
  propertyType: v.string(),
  amenities: v.array(v.string()),
  photos: v.array(v.string()),
  petFriendly: v.boolean(),
  utilitiesIncluded: v.boolean(),
  parkingIncluded: v.boolean(),
  availableFrom: v.number(),
  minStay: v.number(),
  tags: v.array(v.string()),
  lat: v.number(),
  lng: v.number(),
  maxGuests: v.number(),
  maxStay: v.number(),
  securityDeposit: v.number(),
  cleaningFee: v.number(),
  cancellationPolicy,
  houseRules: v.string(),
  checkInInstructions: v.string(),
};

type EditableInput = {
  [K in keyof typeof editableFields]?: K extends "amenities" | "photos" | "tags"
    ? string[]
    : K extends "petFriendly" | "utilitiesIncluded" | "parkingIncluded"
      ? boolean
      : K extends "cancellationPolicy"
        ? "flexible" | "moderate" | "strict"
        : K extends "title" | "description" | "city" | "state" | "zip" | "address" | "propertyType" | "houseRules" | "checkInInstructions"
          ? string
          : number;
};

async function normalizeFields(ctx: MutationCtx, input: EditableInput) {
  const out: Partial<Doc<"listings">> = {};
  if (input.title !== undefined) out.title = cleanString(input.title, "Title", 120, { required: true, min: 3 });
  if (input.description !== undefined)
    out.description = cleanString(input.description, "Description", 5000, { required: true, min: 10 });
  if (input.city !== undefined) out.city = canonicalCity(cleanString(input.city, "City", 80, { required: true }) ?? "");
  if (input.state !== undefined) {
    const code = normalizeState(input.state);
    if (!code) throw new Error("State must be a US state name or two-letter code");
    out.state = code;
  }
  if (input.zip !== undefined) {
    const zip = cleanString(input.zip, "ZIP", 10, { required: true })!;
    if (!/^\d{5}(-\d{4})?$/.test(zip)) throw new Error("ZIP must be 5 digits (or ZIP+4)");
    out.zip = zip;
  }
  if (input.address !== undefined) out.address = cleanString(input.address, "Address", 200, { required: true });
  if (input.price !== undefined) out.price = checkNumber(input.price, "Price", 1, 100000);
  if (input.bedrooms !== undefined) out.bedrooms = checkNumber(input.bedrooms, "Bedrooms", 0, 20, { integer: true });
  if (input.bathrooms !== undefined) {
    out.bathrooms = checkNumber(input.bathrooms, "Bathrooms", 0, 20);
    if (!Number.isInteger(out.bathrooms * 2)) throw new Error("Bathrooms must be in half steps");
  }
  if (input.propertyType !== undefined) out.propertyType = canonicalPropertyType(input.propertyType);
  if (input.amenities !== undefined) {
    if (input.amenities.length > 50) throw new Error("At most 50 amenities");
    const list: string[] = [];
    for (const a of input.amenities) {
      const s = cleanString(a, "Amenity", 60);
      if (s && !list.includes(s)) list.push(s);
    }
    out.amenities = list;
  }
  if (input.photos !== undefined) {
    if (input.photos.length > 30) throw new Error("At most 30 photos");
    const list: string[] = [];
    for (const p of input.photos) list.push(await resolvePhoto(ctx, p));
    out.photos = list;
  }
  if (input.petFriendly !== undefined) out.petFriendly = input.petFriendly;
  if (input.utilitiesIncluded !== undefined) out.utilitiesIncluded = input.utilitiesIncluded;
  if (input.parkingIncluded !== undefined) out.parkingIncluded = input.parkingIncluded;
  if (input.availableFrom !== undefined)
    out.availableFrom = checkNumber(input.availableFrom, "Available from", 0, Date.now() + 3 * 365 * DAY_MS);
  if (input.minStay !== undefined) out.minStay = checkNumber(input.minStay, "Minimum stay", 1, 24, { integer: true });
  if (input.maxStay !== undefined) out.maxStay = checkNumber(input.maxStay, "Maximum stay", 1, 36, { integer: true });
  if (input.tags !== undefined) {
    if (input.tags.length > 40) throw new Error("Too many tags");
    out.tags = sanitizeTags(input.tags);
  }
  if (input.lat !== undefined) out.lat = checkNumber(input.lat, "Latitude", -90, 90);
  if (input.lng !== undefined) out.lng = checkNumber(input.lng, "Longitude", -180, 180);
  if (input.maxGuests !== undefined) out.maxGuests = checkNumber(input.maxGuests, "Max guests", 1, 30, { integer: true });
  if (input.securityDeposit !== undefined)
    out.securityDeposit = checkNumber(input.securityDeposit, "Security deposit", 0, 100000);
  if (input.cleaningFee !== undefined) out.cleaningFee = checkNumber(input.cleaningFee, "Cleaning fee", 0, 10000);
  if (input.cancellationPolicy !== undefined) out.cancellationPolicy = input.cancellationPolicy;
  if (input.houseRules !== undefined) out.houseRules = cleanString(input.houseRules, "House rules", 2000) ?? "";
  if (input.checkInInstructions !== undefined)
    out.checkInInstructions = cleanString(input.checkInInstructions, "Check-in instructions", 2000) ?? "";
  return out;
}

/** Host tags + system tags derived from structured fields, sanitized. */
function computeTags(l: Pick<Doc<"listings">, "amenities" | "petFriendly" | "parkingIncluded"> & { tags?: string[] }) {
  return sanitizeTags([...(l.tags ?? []), ...deriveSystemTags(l)], 24);
}

function computeSearchText(l: Pick<
  Doc<"listings">,
  "title" | "description" | "city" | "state" | "zip" | "propertyType" | "amenities" | "tags"
>) {
  return buildSearchText(l);
}

// ---------------------------------------------------------------------------
// Host CRUD
// ---------------------------------------------------------------------------

export const create = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    city: v.string(),
    state: v.string(),
    zip: v.string(),
    address: v.string(),
    price: v.number(),
    bedrooms: v.number(),
    bathrooms: v.number(),
    propertyType: v.string(),
    amenities: v.array(v.string()),
    photos: v.array(v.string()),
    petFriendly: v.boolean(),
    utilitiesIncluded: v.boolean(),
    parkingIncluded: v.boolean(),
    availableFrom: v.number(),
    minStay: v.optional(v.number()),
    tags: v.optional(v.array(v.string())),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    maxGuests: v.optional(v.number()),
    maxStay: v.optional(v.number()),
    securityDeposit: v.optional(v.number()),
    cleaningFee: v.optional(v.number()),
    cancellationPolicy: v.optional(cancellationPolicy),
    houseRules: v.optional(v.string()),
    checkInInstructions: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (user.role !== "landlord" && user.role !== "admin") {
      throw new Error("Only hosts can create listings. Switch your account to host first.");
    }
    await rateLimit(ctx, `listing_create:${user._id}`, 20, DAY_MS);
    if ((args.lat === undefined) !== (args.lng === undefined)) throw new Error("Provide both lat and lng");
    const f = await normalizeFields(ctx, { ...args, minStay: args.minStay ?? 1, tags: args.tags ?? [] });
    if (f.maxStay !== undefined && f.maxStay < f.minStay!) throw new Error("Maximum stay must be at least the minimum stay");
    if (f.photos!.length === 0) throw new Error("Add at least one photo");

    const base = {
      title: f.title!,
      description: f.description!,
      city: f.city!,
      state: f.state!,
      zip: f.zip!,
      propertyType: f.propertyType!,
      amenities: f.amenities!,
      petFriendly: f.petFriendly!,
      parkingIncluded: f.parkingIncluded!,
      tags: f.tags,
    };
    const tags = computeTags(base);
    const now = Date.now();
    return await ctx.db.insert("listings", {
      ...f,
      ...base,
      landlordId: user._id,
      address: f.address!,
      price: f.price!,
      bedrooms: f.bedrooms!,
      bathrooms: f.bathrooms!,
      photos: f.photos!,
      utilitiesIncluded: f.utilitiesIncluded!,
      availableFrom: f.availableFrom!,
      minStay: f.minStay!,
      tags,
      searchText: computeSearchText({ ...base, tags }),
      status: "pending",
      createdAt: now,
      updatedAt: now,
      views: 0,
    });
  },
});

// Fields whose change by a non-admin sends a live listing back to moderation
// (moving a listing to another city/state is as material as a new address).
const REVIEWED_FIELDS = ["title", "description", "photos", "address", "city", "state", "zip"] as const;

export const update = mutation({
  args: {
    id: v.id("listings"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    zip: v.optional(v.string()),
    address: v.optional(v.string()),
    price: v.optional(v.number()),
    bedrooms: v.optional(v.number()),
    bathrooms: v.optional(v.number()),
    propertyType: v.optional(v.string()),
    amenities: v.optional(v.array(v.string())),
    photos: v.optional(v.array(v.string())),
    petFriendly: v.optional(v.boolean()),
    utilitiesIncluded: v.optional(v.boolean()),
    parkingIncluded: v.optional(v.boolean()),
    availableFrom: v.optional(v.number()),
    minStay: v.optional(v.number()),
    tags: v.optional(v.array(v.string())),
    lat: v.optional(v.number()),
    lng: v.optional(v.number()),
    maxGuests: v.optional(v.number()),
    maxStay: v.optional(v.number()),
    securityDeposit: v.optional(v.number()),
    cleaningFee: v.optional(v.number()),
    cancellationPolicy: v.optional(cancellationPolicy),
    houseRules: v.optional(v.string()),
    checkInInstructions: v.optional(v.string()),
    /** Optional numeric fields to remove (a host emptied the field in the form). */
    clear: v.optional(
      v.array(v.union(v.literal("maxStay"), v.literal("securityDeposit"), v.literal("cleaningFee"), v.literal("maxGuests")))
    ),
  },
  handler: async (ctx, { id, clear, ...input }) => {
    const { user, listing } = await requireListingOwner(ctx, id);
    for (const k of clear ?? []) {
      if (input[k] !== undefined) throw new Error(`Cannot both set and clear ${k}`);
    }
    if ((input.lat === undefined) !== (input.lng === undefined)) throw new Error("Provide both lat and lng");
    const f = await normalizeFields(ctx, input);
    if (f.photos && f.photos.length === 0) throw new Error("A listing needs at least one photo");
    const merged = { ...listing, ...f };
    for (const k of clear ?? []) merged[k] = undefined;
    if (merged.maxStay !== undefined && merged.maxStay < merged.minStay) {
      throw new Error("Maximum stay must be at least the minimum stay");
    }
    // Tags: when the host sends tags, replace host tags; system tags are always re-derived.
    // Stored tags include system tags derived from the OLD fields; strip those first so a
    // removed amenity (e.g. pool) does not leave a stale feature tag behind.
    const staleSystem = new Set(deriveSystemTags(listing));
    const hostTags = f.tags ?? (listing.tags ?? []).filter((t) => !staleSystem.has(t));
    const tags = computeTags({ ...merged, tags: hostTags });
    const patch: Partial<Doc<"listings">> = {
      ...f,
      tags,
      searchText: computeSearchText({ ...merged, tags }),
      updatedAt: Date.now(),
    };
    for (const k of clear ?? []) patch[k] = undefined;

    // Re-review: content changes by a non-admin send live/approved listings back to moderation.
    const contentChanged = REVIEWED_FIELDS.some(
      (k) => f[k] !== undefined && JSON.stringify(f[k]) !== JSON.stringify(listing[k])
    );
    const actorIsAdmin = isAdmin(user);
    let resubmitted = false;
    if (!actorIsAdmin) {
      if (listing.status === "rejected") {
        patch.status = "pending";
        patch.rejectionReason = undefined;
        resubmitted = true;
      } else if (contentChanged && (listing.status === "active" || listing.status === "inactive")) {
        patch.status = "pending";
        patch.approvedAt = undefined;
        resubmitted = true;
      }
    } else if (listing.landlordId !== user._id) {
      await audit(ctx, user._id, "listing.admin_edit", { table: "listings", id }, Object.keys(f).join(","));
    }
    await ctx.db.patch(id, patch);
    return { id, status: patch.status ?? listing.status, resubmittedForReview: resubmitted };
  },
});

/** inactive -> active, only for listings an admin has approved. */
export const publish = mutation({
  args: { id: v.id("listings") },
  handler: async (ctx, { id }) => {
    const { listing } = await requireListingOwner(ctx, id);
    if (listing.status === "active") return { status: "active" as const };
    if (listing.status !== "inactive" || !listing.approvedAt) {
      throw new Error("This listing must be approved by our team before it can go live");
    }
    await ctx.db.patch(id, { status: "active", updatedAt: Date.now() });
    return { status: "active" as const };
  },
});

/** active -> inactive. */
export const unpublish = mutation({
  args: { id: v.id("listings") },
  handler: async (ctx, { id }) => {
    const { listing } = await requireListingOwner(ctx, id);
    if (listing.status === "inactive") return { status: "inactive" as const };
    if (listing.status !== "active") throw new Error("Only live listings can be unpublished");
    await ctx.db.patch(id, { status: "inactive", updatedAt: Date.now() });
    return { status: "inactive" as const };
  },
});

const CASCADE_BATCH = 200;

/** Deletes up to CASCADE_BATCH rows per dependent table. Returns true when more remain. */
async function cascadeBatch(ctx: MutationCtx, listingId: Id<"listings">): Promise<boolean> {
  let more = false;
  const saved = await ctx.db
    .query("savedListings")
    .withIndex("by_listing", (q) => q.eq("listingId", listingId))
    .take(CASCADE_BATCH);
  const blocks = await ctx.db
    .query("availabilityBlocks")
    .withIndex("by_listing", (q) => q.eq("listingId", listingId))
    .take(CASCADE_BATCH);
  const views = await ctx.db
    .query("listingViews")
    .withIndex("by_listing_day", (q) => q.eq("listingId", listingId))
    .take(CASCADE_BATCH);
  const videos = await ctx.db
    .query("listingVideos")
    .withIndex("by_listing", (q) => q.eq("listingId", listingId))
    .take(CASCADE_BATCH);
  for (const batch of [saved, blocks, views, videos]) {
    for (const row of batch) await ctx.db.delete(row._id);
    if (batch.length === CASCADE_BATCH) more = true;
  }
  return more;
}

export const cascadeDelete = internalMutation({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    if (await cascadeBatch(ctx, listingId)) {
      await ctx.scheduler.runAfter(0, internal.listings.cascadeDelete, { listingId });
    }
  },
});

export const deleteListing = mutation({
  args: { id: v.id("listings") },
  handler: async (ctx, { id }) => {
    const { user, listing } = await requireListingOwner(ctx, id);
    // Open or live bookings would be left pointing at a deleted listing (a guest could
    // still confirm an accepted/offered booking). The host must resolve them first.
    for (const status of ["requested", "offered", "accepted", "confirmed", "active"] as const) {
      const live = await ctx.db
        .query("bookings")
        .withIndex("by_listing_status", (q) => q.eq("listingId", id).eq("status", status))
        .first();
      if (live) {
        throw new Error(
          status === "confirmed" || status === "active"
            ? "This listing has confirmed or in-progress stays and cannot be deleted. Unpublish it instead."
            : "This listing has open booking requests or offers. Decline or withdraw them before deleting."
        );
      }
    }
    if (listing.landlordId !== user._id) {
      await audit(ctx, user._id, "listing.delete", { table: "listings", id }, listing.title.slice(0, 120));
    }
    await ctx.db.delete(id);
    if (await cascadeBatch(ctx, id)) {
      await ctx.scheduler.runAfter(0, internal.listings.cascadeDelete, { listingId: id });
    }
    return null;
  },
});

// ---------------------------------------------------------------------------
// Moderation (admin)
// ---------------------------------------------------------------------------

export const approveListing = mutation({
  args: { id: v.id("listings") },
  handler: async (ctx, { id }) => {
    const admin = await requireAdmin(ctx);
    const listing = await ctx.db.get(id);
    if (!listing) throw new Error("Listing not found");
    if (listing.status === "active") return { status: "active" as const, alreadyApproved: true };
    if (listing.status !== "pending" && listing.status !== "rejected") {
      throw new Error(`Cannot approve a listing in status "${listing.status}"`);
    }
    const now = Date.now();
    const firstApproval = !listing.alertsSentAt;
    await ctx.db.patch(id, {
      status: "active",
      approvedAt: now,
      rejectionReason: undefined,
      updatedAt: now,
      ...(firstApproval ? { alertsSentAt: now } : {}),
    });
    await audit(ctx, admin._id, "listing.approve", { table: "listings", id });
    await notify(ctx, listing.landlordId, {
      type: "listing_approved",
      title: "Your listing is live",
      body: `"${listing.title}" was approved and is now visible to guests.`,
      link: `/listings/${id}`,
      email: {
        subject: "Your listing is live",
        paragraphs: [`Good news: "${listing.title}" passed review and is now visible in search.`],
        ctaLabel: "View listing",
      },
    });
    if (firstApproval) {
      await ctx.scheduler.runAfter(0, internal.emails.sendSavedSearchAlerts, { listingId: id });
    }
    return { status: "active" as const, alreadyApproved: false };
  },
});

export const rejectListing = mutation({
  args: { id: v.id("listings"), reason: v.string() },
  handler: async (ctx, { id, reason }) => {
    const admin = await requireAdmin(ctx);
    const why = cleanString(reason, "Reason", 1000, { required: true })!;
    const listing = await ctx.db.get(id);
    if (!listing) throw new Error("Listing not found");
    await ctx.db.patch(id, {
      status: "rejected",
      rejectionReason: why,
      approvedAt: undefined,
      updatedAt: Date.now(),
    });
    await audit(ctx, admin._id, "listing.reject", { table: "listings", id }, why.slice(0, 500));
    await notify(ctx, listing.landlordId, {
      type: "listing_rejected",
      title: "Your listing needs changes",
      body: why,
      link: `/dashboard/landlord/listings/${id}/edit`,
      email: {
        subject: "Your listing needs changes",
        paragraphs: [
          `"${listing.title}" was not approved yet. Reason from our review team:`,
          why,
          "Edit the listing and save it to resubmit for review.",
        ],
        ctaLabel: "Edit listing",
      },
    });
    return { status: "rejected" as const };
  },
});

export const adminList = query({
  args: {
    status: v.optional(v.union(v.literal("active"), v.literal("inactive"), v.literal("pending"), v.literal("rejected"))),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { status, paginationOpts }) => {
    await requireAdmin(ctx);
    const result = status
      ? await ctx.db
          .query("listings")
          .withIndex("by_status_created", (q) => q.eq("status", status))
          .order("desc")
          .paginate(paginationOpts)
      : await ctx.db.query("listings").order("desc").paginate(paginationOpts);
    const page = await Promise.all(
      result.page.map(async (l) => {
        const landlord = await ctx.db.get(l.landlordId);
        const { searchText: _s, ...rest } = l;
        return {
          ...rest,
          landlord: landlord ? { _id: landlord._id, name: landlord.name, email: landlord.email } : null,
        };
      })
    );
    return { ...result, page };
  },
});

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

async function guestHasStay(ctx: QueryCtx, guestId: Id<"users">, listingId: Id<"listings">) {
  for (const status of ["confirmed", "active", "completed"] as const) {
    const b = await ctx.db
      .query("bookings")
      .withIndex("by_guest_status", (q) => q.eq("guestId", guestId).eq("status", status))
      .filter((q) => q.eq(q.field("listingId"), listingId))
      .first();
    if (b) return true;
  }
  return false;
}

export const getById = query({
  args: { id: v.id("listings") },
  handler: async (ctx, { id }) => {
    const listing = await ctx.db.get(id);
    if (!listing) return null;
    const viewer = await getCurrentUser(ctx);
    const isOwner = viewer?._id === listing.landlordId;
    const admin = isAdmin(viewer);
    if (listing.status !== "active" && !isOwner && !admin) return null;

    const landlord = await ctx.db.get(listing.landlordId);
    const host = landlord ? { ...publicUser(landlord)!, ...(await hostStats(ctx, landlord._id)) } : null;
    const videos = await ctx.db
      .query("listingVideos")
      .withIndex("by_listing", (q) => q.eq("listingId", id))
      .take(10);
    const ready = videos.find((vid) => vid.status === "ready" && vid.playbackId);
    const video = ready
      ? { playbackId: ready.playbackId!, aspectRatio: ready.aspectRatio, durationSec: ready.durationSec }
      : null;

    const canSeeAddress = isOwner || admin || (viewer ? await guestHasStay(ctx, viewer._id, id) : false);
    const base = publicDetail(listing);
    return {
      ...base,
      ...(canSeeAddress
        ? { address: listing.address, checkInInstructions: listing.checkInInstructions, lat: listing.lat, lng: listing.lng }
        : {}),
      ...(isOwner || admin
        ? { rejectionReason: listing.rejectionReason, approvedAt: listing.approvedAt, featuredUntil: listing.featuredUntil }
        : {}),
      host,
      video,
      viewer: { isOwner, isAdmin: admin, canSeeAddress },
    };
  },
});

export const getForEdit = query({
  args: { id: v.id("listings") },
  handler: async (ctx, { id }) => {
    const { listing } = await requireListingOwner(ctx, id);
    return listing;
  },
});

export const myListings = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("listings")
      .withIndex("by_landlord", (q) => q.eq("landlordId", user._id))
      .order("desc")
      .take(200);
    return rows.map(({ searchText: _s, ...rest }) => rest);
  },
});

export const byLandlordPublic = query({
  args: { landlordId: v.id("users") },
  handler: async (ctx, { landlordId }) => {
    const rows = await ctx.db
      .query("listings")
      .withIndex("by_landlord_status", (q) => q.eq("landlordId", landlordId).eq("status", "active"))
      .order("desc")
      .take(50);
    const now = Date.now();
    return rows.map((l) => listingCard(l, now));
  },
});

// ---------------------------------------------------------------------------
// Search (ADR-003)
// ---------------------------------------------------------------------------

export const intentValidator = v.object({
  raw: v.optional(v.string()),
  text: v.optional(v.string()),
  city: v.optional(v.string()),
  state: v.optional(v.string()),
  propertyType: v.optional(v.string()),
  tags: v.array(v.string()),
  minPrice: v.optional(v.number()),
  maxPrice: v.optional(v.number()),
  bedrooms: v.optional(v.number()),
  bathrooms: v.optional(v.number()),
  petFriendly: v.optional(v.boolean()),
  utilitiesIncluded: v.optional(v.boolean()),
  parkingIncluded: v.optional(v.boolean()),
  stayMonths: v.optional(v.number()),
  sort: v.optional(v.union(v.literal("price_asc"), v.literal("price_desc"), v.literal("newest"))),
});

export const boundsValidator = v.object({
  north: v.number(),
  south: v.number(),
  east: v.number(),
  west: v.number(),
});
type Bounds = { north: number; south: number; east: number; west: number };

/**
 * Hard filters shared by search and saved-search alerts. Tags are NOT a hard
 * filter here (they rank); callers decide how to treat tag overlap.
 */
export function matchesIntentFilters(l: Doc<"listings">, intent: SearchIntent, bounds?: Bounds): boolean {
  if (intent.state && (normalizeState(l.state) ?? l.state) !== intent.state) return false;
  if (intent.city && l.city.trim().toLowerCase() !== intent.city.trim().toLowerCase()) return false;
  if (intent.propertyType && l.propertyType.toLowerCase() !== intent.propertyType.toLowerCase()) return false;
  if (intent.minPrice !== undefined && l.price < intent.minPrice) return false;
  if (intent.maxPrice !== undefined && l.price > intent.maxPrice) return false;
  if (intent.bedrooms !== undefined && l.bedrooms < intent.bedrooms) return false;
  if (intent.bathrooms !== undefined && l.bathrooms < intent.bathrooms) return false;
  if (intent.petFriendly && !l.petFriendly) return false;
  if (intent.utilitiesIncluded && !l.utilitiesIncluded) return false;
  if (intent.parkingIncluded && !l.parkingIncluded) return false;
  if (intent.stayMonths !== undefined) {
    if (l.minStay > intent.stayMonths) return false;
    if (l.maxStay !== undefined && l.maxStay < intent.stayMonths) return false;
  }
  if (bounds && l.lat !== undefined && l.lng !== undefined) {
    if (l.lat > bounds.north || l.lat < bounds.south) return false;
    const inLng = bounds.west <= bounds.east
      ? l.lng >= bounds.west && l.lng <= bounds.east
      : l.lng >= bounds.west || l.lng <= bounds.east; // antimeridian
    if (!inLng) return false;
  }
  return true;
}

export function tagOverlap(l: Doc<"listings">, tags: readonly string[]) {
  if (!tags.length) return 0;
  const own = new Set(l.tags ?? []);
  let n = 0;
  for (const t of tags) if (own.has(t)) n++;
  return n;
}

function buildTextQuery(intent: SearchIntent): string {
  const parts = [intent.text, ...intent.tags.map(tagLabel), intent.propertyType ?? ""];
  // Convex search caps query terms; keep the first 16.
  return parts.join(" ").split(/\s+/).filter(Boolean).slice(0, 16).join(" ").slice(0, 300);
}

async function indexCandidates(ctx: QueryCtx, intent: SearchIntent): Promise<Doc<"listings">[]> {
  if (intent.city) {
    const byCity = await ctx.db
      .query("listings")
      .withIndex("by_status_city", (q) => q.eq("status", "active").eq("city", intent.city!))
      .order("desc")
      .take(SEARCH_CANDIDATES);
    if (byCity.length) return byCity;
  }
  if (intent.state) {
    return await ctx.db
      .query("listings")
      .withIndex("by_status_state", (q) => q.eq("status", "active").eq("state", intent.state!))
      .order("desc")
      .take(SEARCH_CANDIDATES);
  }
  return await ctx.db
    .query("listings")
    .withIndex("by_status_created", (q) => q.eq("status", "active"))
    .order("desc")
    .take(SEARCH_CANDIDATES);
}

export async function runSearch(
  ctx: QueryCtx,
  input: Partial<SearchIntent>,
  opts: { page?: number; pageSize?: number; bounds?: Bounds }
) {
  const intent = sanitizeIntent(input);
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const pageSize = Math.min(48, Math.max(1, Math.floor(opts.pageSize ?? 24)));
  const now = Date.now();

  const textQuery = buildTextQuery(intent);
  const textRank = new Map<Id<"listings">, number>();
  let candidates: Doc<"listings">[] = [];
  let usedText = false;

  if (textQuery) {
    usedText = true;
    candidates = await ctx.db
      .query("listings")
      .withSearchIndex("search_text", (q) => {
        let s = q.search("searchText", textQuery).eq("status", "active");
        if (intent.state) s = s.eq("state", intent.state);
        if (intent.propertyType) s = s.eq("propertyType", intent.propertyType);
        return s;
      })
      .take(SEARCH_CANDIDATES);
    candidates.forEach((l, i) => textRank.set(l._id, i));
  }

  let filtered = candidates.filter((l) => matchesIntentFilters(l, intent, opts.bounds));
  let approximate = candidates.length >= SEARCH_CANDIDATES;

  // Fallback: structured intent but no text hits (e.g. tags matched nothing in
  // listing copy). Use the index path; tags rank instead of filter.
  const hasStructuredScope = Boolean(intent.state || intent.city || intent.propertyType);
  if (!usedText || (filtered.length === 0 && (hasStructuredScope || intent.tags.length))) {
    const fromIndex = await indexCandidates(ctx, intent);
    approximate = fromIndex.length >= SEARCH_CANDIDATES;
    filtered = fromIndex.filter((l) => matchesIntentFilters(l, intent, opts.bounds));
    if (usedText && !hasStructuredScope) {
      // Only tags (and maybe free text) were given: require at least one tag hit.
      filtered = filtered.filter((l) => tagOverlap(l, intent.tags) > 0);
    }
    textRank.clear();
  }

  const n = Math.max(1, textRank.size);
  const score = (l: Doc<"listings">) => {
    const rank = textRank.get(l._id);
    const textScore = rank === undefined ? 0 : ((n - rank) / n) * 5;
    return tagOverlap(l, intent.tags) * 10 + textScore + (isFeaturedNow(l, now) ? 3 : 0);
  };
  const scored = filtered.map((l) => ({ l, s: score(l) }));
  switch (intent.sort) {
    case "price_asc":
      scored.sort((a, b) => a.l.price - b.l.price || b.s - a.s);
      break;
    case "price_desc":
      scored.sort((a, b) => b.l.price - a.l.price || b.s - a.s);
      break;
    case "newest":
      scored.sort((a, b) => b.l.createdAt - a.l.createdAt);
      break;
    default:
      scored.sort((a, b) => b.s - a.s || b.l.createdAt - a.l.createdAt);
  }

  const tagCounts = new Map<string, number>();
  const typeCounts = new Map<string, number>();
  for (const { l } of scored) {
    for (const t of l.tags ?? []) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    typeCounts.set(l.propertyType, (typeCounts.get(l.propertyType) ?? 0) + 1);
  }

  const start = (page - 1) * pageSize;
  return {
    results: scored.slice(start, start + pageSize).map(({ l }) => listingCard(l, now)),
    total: scored.length,
    page,
    pageSize,
    hasMore: start + pageSize < scored.length,
    facets: {
      tags: [...tagCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([id, count]) => ({ id, count })),
      propertyTypes: [...typeCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([type, count]) => ({ type, count })),
    },
    approximate,
  };
}

export const search = query({
  args: {
    intent: intentValidator,
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
    bounds: v.optional(boundsValidator),
  },
  handler: async (ctx, { intent, page, pageSize, bounds }) => {
    return await runSearch(ctx, intent as Partial<SearchIntent>, { page, pageSize, bounds });
  },
});

/** Free-text search for API callers and agents: parses intent server-side. */
export const searchByQuery = query({
  args: { q: v.string(), page: v.optional(v.number()), pageSize: v.optional(v.number()) },
  handler: async (ctx, { q, page, pageSize }) => {
    const intent = parseIntent(q.slice(0, 300));
    const results = await runSearch(ctx, intent, { page, pageSize });
    return { intent, ...results };
  },
});

export const getFeatured = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const featured = await ctx.db
      .query("listings")
      .withIndex("by_featured", (q) => q.eq("featured", true).gt("featuredUntil", now))
      .take(24);
    const out = featured.filter((l) => l.status === "active").slice(0, 8);
    if (out.length < 8) {
      const seen = new Set(out.map((l) => l._id));
      const newest = await ctx.db
        .query("listings")
        .withIndex("by_status_created", (q) => q.eq("status", "active"))
        .order("desc")
        .take(16);
      for (const l of newest) {
        if (out.length >= 8) break;
        if (!seen.has(l._id)) out.push(l);
      }
    }
    return out.map((l) => listingCard(l, now));
  },
});

/** Tag popularity across the newest active listings (bounded sample). */
export const getTagCounts = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("listings")
      .withIndex("by_status_created", (q) => q.eq("status", "active"))
      .order("desc")
      .take(500);
    const counts = new Map<string, number>();
    for (const l of rows) for (const t of l.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
    return {
      tags: [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count })),
      sampleSize: rows.length,
      approximate: rows.length >= 500,
    };
  },
});

// ---------------------------------------------------------------------------
// Views (daily rollups; listing doc is never patched)
// ---------------------------------------------------------------------------

export function utcDay(ts: number) {
  return new Date(ts).toISOString().slice(0, 10);
}

export const recordView = mutation({
  args: { listingId: v.id("listings"), sessionKey: v.string() },
  handler: async (ctx, { listingId, sessionKey }) => {
    const key = sessionKey.trim();
    if (key.length < 8 || key.length > 100 || !/^[A-Za-z0-9_-]+$/.test(key)) return { counted: false };
    const listing = await ctx.db.get(listingId);
    if (!listing || listing.status !== "active") return { counted: false };
    const viewer = await getCurrentUser(ctx);
    if (viewer && viewer._id === listing.landlordId) return { counted: false };
    try {
      await rateLimit(ctx, `view:${key}:${listingId}`, 1, 60 * 60 * 1000);
    } catch {
      return { counted: false };
    }
    const day = utcDay(Date.now());
    const row = await ctx.db
      .query("listingViews")
      .withIndex("by_listing_day", (q) => q.eq("listingId", listingId).eq("day", day))
      .unique();
    if (row) await ctx.db.patch(row._id, { count: row.count + 1 });
    else await ctx.db.insert("listingViews", { listingId, day, count: 1 });
    return { counted: true };
  },
});

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

/** Cron target: clear expired featured boosts. */
export const expireFeatured = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const rows = await ctx.db
      .query("listings")
      // Lower bound excludes rows with no featuredUntil (undefined sorts first in Convex
      // indexes); without it 200+ open-ended boosts would make this reschedule forever.
      .withIndex("by_featured", (q) => q.eq("featured", true).gte("featuredUntil", 0).lt("featuredUntil", now))
      .take(200);
    let cleared = 0;
    for (const l of rows) {
      await ctx.db.patch(l._id, { featured: false });
      cleared++;
    }
    if (rows.length === 200) await ctx.scheduler.runAfter(0, internal.listings.expireFeatured, {});
    return { cleared };
  },
});

/** Card + alert fields for an active listing (used by saved-search alert emails). */
export const getForAlert = internalQuery({
  args: { listingId: v.id("listings") },
  handler: async (ctx, { listingId }) => {
    const l = await ctx.db.get(listingId);
    if (!l || l.status !== "active") return null;
    return l;
  },
});

/**
 * One-off migration: fills searchText/tags and normalizes state codes on
 * listings created before ADR-003. Run with:
 *   npx convex run listings:backfillSearchText '{}'
 * It pages through the table and reschedules itself until done.
 */
export const backfillSearchText = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())), batchSize: v.optional(v.number()), force: v.optional(v.boolean()) },
  handler: async (ctx, { cursor, batchSize, force }) => {
    const numItems = Math.min(200, Math.max(1, batchSize ?? 100));
    const res = await ctx.db.query("listings").paginate({ cursor: cursor ?? null, numItems });
    let updated = 0;
    for (const l of res.page) {
      const city = canonicalCity(l.city);
      if (!force && l.searchText && l.tags && city === l.city) continue;
      const state = normalizeState(l.state) ?? l.state;
      const tags = computeTags({ ...l, tags: l.tags ?? [] });
      await ctx.db.patch(l._id, { city, state, tags, searchText: computeSearchText({ ...l, city, state, tags }) });
      updated++;
    }
    if (!res.isDone) {
      await ctx.scheduler.runAfter(0, internal.listings.backfillSearchText, {
        cursor: res.continueCursor,
        batchSize: numItems,
        force,
      });
    }
    return { updated, done: res.isDone };
  },
});
