import { matchesSearch, availableSearchStay, type SearchFilters } from "@/lib/search";
import { distanceMiles } from "@/lib/geo";
import demo from "./public-demo.json";

const byId = new Map(demo.listings.map(item => [item._id, item]));
type Criteria = SearchFilters & {
  id?: string;
  userId?: string;
  landlordId?: string;
  paginationOpts?: {cursor?: string | null; numItems?: number};
};

function page<T>(rows: T[], args: Criteria, limit = 24) {
  const start = Math.max(0, Number(args.paginationOpts?.cursor) || 0);
  const count = Math.min(limit, Math.max(1, args.paginationOpts?.numItems || limit));
  const items = rows.slice(start, start + count);
  const end = start + items.length;
  return { page: items, isDone: end >= rows.length, continueCursor: String(end) };
}

// Only anonymous public results from the local demo catalog are bundled.
// Filtering, date matching and distance use the existing application functions.
function search(args: Criteria) {
  const order = demo.orderedIds[args.sort ?? "newest"] ?? demo.orderedIds.newest;
  const rows = order.flatMap(id => {
    const item = byId.get(id);
    if (!item || !matchesSearch(item, args)) return [];
    if (args.propertyId && args.propertyId !== item.publicId && args.propertyId !== id) return [];
    const stay = availableSearchStay(item, [], args);
    if (args.moveIn !== undefined && args.moveOut !== undefined && !stay) return [];
    return [{
      ...item,
      ...(stay ? {matchedMoveIn: stay.moveIn, matchedMoveOut: stay.moveOut} : {}),
      ...(args.nearLatitude !== undefined && args.nearLongitude !== undefined ? {
        distanceMiles: Math.round(10 * distanceMiles(
          {latitude: args.nearLatitude, longitude: args.nearLongitude},
          {latitude: item.mapLatitude, longitude: item.mapLongitude}
        )) / 10
      } : {})
    }];
  });
  return page(rows, args);
}

export function readCatalog(name: string, args: Criteria): unknown {
  switch (name) {
    case "geo:indexStatus":
    case "recommendations:status": return true;
    case "search:listings":
    case "housingRequests:preview": return search(args);
    case "listings:getById": return byId.get(args.id ?? "") ?? null;
    case "listings:getFeatured": return demo.featuredIds.map(id => byId.get(id));
    case "units:publicUnits":
      return page(demo.listings.filter(row => row.propertyGroupId === args.propertyGroupId),args);
    case "publicOwnerListings:list":
      return page(demo.listings.filter(row => row.landlordId === args.landlordId),args);
    case "users:getPublicProfile": return args.userId === demo.owner._id ? demo.owner : null;
    case "reviews:getAverageRating": return {average: 0, count: 0};
    case "reviews:listPublic": return page([],args);
    case "availability:getByListing":
    case "media:forListing": return [];
    case "responsiveness:publicTime": return null;
    case "phoneContacts:availability": return {status:"unavailable",expiresAt:null,revision:null};
    case "geo:capabilities": return {placeNames:false,provider:"census"};
    case "marketInsights:overview": return demo.overview;
    case "analytics:getPricesByCity": return demo.prices;
    default: return args.paginationOpts ? page([],args) : null;
  }
}
