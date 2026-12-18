import { convexTest } from "convex-test";
import type { FunctionReference } from "convex/server";
import { getFunctionName } from "convex/server";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { authUser } from "./auth";
import { register as registerGeo } from "./geospatial";
import { seedPublishedFixtures } from "./publication";

/**
 * A small, realistic world for QA fixture screens (docs/qa-fixtures.md): an
 * Austin property owner with four rentals, two travelers, an admin, a
 * conversation, a stay request, saved homes and a housing request. Fixture JSON
 * is recorded by running the real Convex functions against it, so the shapes
 * the screens receive are the shapes production returns.
 */
export const QA_NOW = Date.UTC(2026, 11, 10, 15, 0, 0);
const DAY = 86_400_000;
/** Midnight UTC of the QA day: stay dates are whole days. */
const QA_DAY = Date.UTC(2026, 11, 10);
/**
 * Publication needs two https photos, but the sandbox and CI cannot reach a
 * photo host, so the world uses placeholder https URLs and recorded fixtures
 * swap them for local images (`localizePhotos`).
 */
const QA_PHOTO_HOST = "https://qa-photos.example.test/";
export const QA_PHOTOS = [`${QA_PHOTO_HOST}a.jpg`, `${QA_PHOTO_HOST}b.jpg`];
const LOCAL_PHOTOS: Record<string, string> = {
  [`${QA_PHOTO_HOST}a.jpg`]: "/media/globe-hero-poster.jpg",
  [`${QA_PHOTO_HOST}b.jpg`]: "/brand/globe-concept.png",
};
export function localizePhotos(value: unknown): unknown {
  if (typeof value === "string") return LOCAL_PHOTOS[value] ?? value;
  if (Array.isArray(value)) return value.map(localizePhotos);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, localizePhotos(entry)]),
    );
  return value;
}

type Modules = Record<string, () => Promise<unknown>>;

export const qaPeople = {
  landlord: { name: "Maya Chen", email: "maya.chen@example.test" },
  tenant: { name: "Jordan Lee", email: "jordan.lee@example.test" },
  traveler2: { name: "Priya Shah", email: "priya.shah@example.test" },
  admin: { name: "Sam Rivera", email: "sam.rivera@example.test" },
} as const;

export async function seedQaWorld(modules: Modules) {
  const t = convexTest(schema, modules);
  await registerGeo(t);
  const auth = {
    landlord: await authUser(t, qaPeople.landlord),
    tenant: await authUser(t, qaPeople.tenant),
    traveler2: await authUser(t, qaPeople.traveler2),
    admin: await authUser(t, qaPeople.admin),
  };
  const ids = await t.run(async (ctx) => {
    const user = (key: keyof typeof qaPeople, role: "tenant" | "landlord" | "admin") =>
      ctx.db.insert("users", {
        authUserId: auth[key].authUserId,
        role,
        name: qaPeople[key].name,
        email: qaPeople[key].email,
        createdAt: QA_NOW - 120 * DAY,
      });
    const landlord = await user("landlord", "landlord");
    const tenant = await user("tenant", "tenant");
    const traveler2 = await user("traveler2", "tenant");
    const admin = await user("admin", "admin");
    const base = {
      landlordId: landlord,
      city: "Austin",
      state: "TX",
      zip: "78704",
      amenities: ["WiFi", "Washer", "Dryer", "Air conditioning", "Workspace"],
      photos: QA_PHOTOS,
      petFriendly: true,
      utilitiesIncluded: true,
      parkingIncluded: true,
      availableFrom: QA_DAY + 10 * DAY,
      minStay: 1,
      views: 0,
    };
    const homes = [
      {
        title: "Sunlit South Congress loft",
        description:
          "A bright one-bedroom loft two blocks from South Congress, with a full kitchen, a dedicated desk and covered parking. Ideal for travel nurses at St. David's South.",
        address: "1402 S Congress Ave",
        publicId: "FS-204811",
        price: 2650,
        bedrooms: 1,
        bathrooms: 1,
        propertyType: "Apartment",
        status: "active" as const,
      },
      {
        title: "Quiet Travis Heights bungalow",
        description:
          "Two-bedroom bungalow under live oaks with a fenced yard, in-unit laundry and a ten-minute drive to downtown hospitals.",
        address: "915 Kenwood Ave",
        publicId: "FS-204812",
        price: 3400,
        bedrooms: 2,
        bathrooms: 1,
        propertyType: "House",
        status: "active" as const,
      },
      {
        title: "Mueller garden studio",
        description:
          "Furnished studio by Mueller Lake Park with a queen bed, kitchenette and bike storage. Utilities and fast Wi-Fi included.",
        address: "4600 Mueller Blvd",
        publicId: "FS-204813",
        price: 1890,
        bedrooms: 0,
        bathrooms: 1,
        propertyType: "Studio",
        status: "active" as const,
      },
      {
        title: "East Cesar Chavez townhouse",
        description:
          "Three-bedroom townhouse with a rooftop deck, ready for a team or a family on a corporate stay.",
        address: "2209 E Cesar Chavez St",
        publicId: "FS-204814",
        price: 4200,
        bedrooms: 3,
        bathrooms: 2.5,
        propertyType: "Townhouse",
        status: "inactive" as const,
      },
    ];
    const listings: Id<"listings">[] = [];
    for (const [index, home] of homes.entries())
      listings.push(
        await ctx.db.insert("listings", {
          ...base,
          ...home,
          createdAt: QA_NOW - (40 - index * 7) * DAY,
        }),
      );
    // A deployment whose inbox backfill has finished, so folders read as ready.
    await ctx.db.insert("dataMigrations", {
      name: "conversation-inbox-v1",
      cursor: null,
      complete: true,
    });
    return { landlord, tenant, traveler2, admin, listings };
  });
  await seedPublishedFixtures(t);
  const as = {
    landlord: auth.landlord.as,
    tenant: auth.tenant.as,
    traveler2: auth.traveler2.as,
    admin: auth.admin.as,
  };
  const [loft, bungalow, studio] = ids.listings;
  // Conversations, through the real mutations.
  await as.tenant.mutation(api.messages.sendMessage, {
    senderId: ids.tenant,
    receiverId: ids.landlord,
    listingId: loft,
    content:
      "Hi Maya, I start a 13-week contract at St. David's South on January 12. Is the loft free from January 10 to April 11?",
    origin: "inbox",
  });
  await as.landlord.mutation(api.messages.sendMessage, {
    senderId: ids.landlord,
    receiverId: ids.tenant,
    listingId: loft,
    content:
      "Hi Jordan, yes, those dates are open. Parking is covered and the desk faces the window. Happy to set up a video walkthrough.",
    origin: "inbox",
  });
  await as.traveler2.mutation(api.messages.sendMessage, {
    senderId: ids.traveler2,
    receiverId: ids.landlord,
    listingId: bungalow,
    content: "Is the yard fenced on all sides? I travel with a small dog.",
    origin: "inbox",
  });
  // A stay request and saved homes, also through the real mutations.
  await as.tenant.mutation(api.inquiries.create, {
    listingId: loft,
    moveIn: QA_DAY + 31 * DAY,
    moveOut: QA_DAY + 122 * DAY,
    occupants: 1,
    pets: false,
    message: "Travel nurse, 13-week contract. Non-smoker, quiet hours.",
  });
  await as.tenant.mutation(api.saved.save, { tenantId: ids.tenant, listingId: bungalow });
  await as.tenant.mutation(api.saved.save, { tenantId: ids.tenant, listingId: studio });
  await as.tenant.mutation(api.savedSearches.save, {
    userId: ids.tenant,
    name: "Austin under $3,000",
    city: "Austin",
    state: "TX",
    maxPrice: 3000,
    emailAlerts: true,
  });
  await as.tenant.mutation(api.housingRequests.create, {
    userId: ids.tenant,
    city: "Austin",
    state: "TX",
    moveInDate: QA_DAY + 31 * DAY,
    duration: 3,
    maxBudget: 3000,
    bedrooms: 1,
    petFriendly: false,
    description:
      "Travel nurse starting at St. David's South in January. Furnished one-bedroom with parking.",
  });
  return { t, ids, as, auth };
}

export type QaWorld = Awaited<ReturnType<typeof seedQaWorld>>;
type Caller = {
  query: (ref: FunctionReference<"query">, args: never) => Promise<unknown>;
};
export type QaCallSpec = {
  ref: FunctionReference<"query">;
  args: Record<string, unknown>;
};

/** Runs queries as one caller and returns `{ "module:fn": result }`. */
export async function recordResults(caller: Caller, calls: QaCallSpec[]) {
  const results: Record<string, unknown> = {};
  for (const { ref, args } of calls)
    results[getFunctionName(ref)] = await caller.query(ref, args as never);
  return localizePhotos(results) as Record<string, unknown>;
}

/**
 * A value's structure: object keys and value types, arrays by their first
 * element. Two values with the same shape fit the same screen code; the
 * fixture test compares shapes so data edits do not fail it, drift does.
 */
export function shapeOf(value: unknown): unknown {
  if (Array.isArray(value)) return value.length ? [shapeOf(value[0])] : [];
  if (value === null) return "null";
  if (typeof value === "object")
    return Object.fromEntries(
      Object.keys(value as object)
        .sort()
        .map((key) => [key, shapeOf((value as Record<string, unknown>)[key])]),
    );
  return typeof value;
}
