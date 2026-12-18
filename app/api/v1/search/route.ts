import { api } from "@/convex/_generated/api";
import { intentToParams } from "@/lib/intent";
import { CACHE_PUBLIC, apiError, baseUrl, convexClient, isoDate, json, options } from "../_lib";

export const OPTIONS = options;

const MAX_Q = 300;
const MAX_PAGE = 50;
const PAGE_SIZE = 24;

/**
 * GET /api/v1/search?q=<free text>&page=<n>
 * Parses intent server-side (same parser as the UI) and returns matching active listings.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const pageRaw = params.get("page");

  if (!q) return apiError(400, "invalid_query", "Query parameter `q` is required.");
  if (q.length > MAX_Q) return apiError(400, "invalid_query", `Query parameter \`q\` must be at most ${MAX_Q} characters.`);
  let page = 1;
  if (pageRaw !== null) {
    if (!/^\d+$/.test(pageRaw)) return apiError(400, "invalid_page", "Query parameter `page` must be a positive integer.");
    page = Number(pageRaw);
    if (page < 1 || page > MAX_PAGE) return apiError(400, "invalid_page", `Query parameter \`page\` must be between 1 and ${MAX_PAGE}.`);
  }

  const client = convexClient();
  if (!client) return apiError(503, "unavailable", "Search is not available right now.");

  try {
    const res = await client.query(api.listings.searchByQuery, { q, page, pageSize: PAGE_SIZE });
    const base = baseUrl(req);
    const searchParams = intentToParams(res.intent);
    return json(
      {
        intent: res.intent,
        searchUrl: `${base}/search?${searchParams.toString()}`,
        results: res.results.map((l) => ({
          id: l._id,
          url: `${base}/listings/${l._id}`,
          title: l.title,
          city: l.city,
          state: l.state,
          price: l.price,
          currency: "USD",
          pricePeriod: "month",
          bedrooms: l.bedrooms,
          bathrooms: l.bathrooms,
          propertyType: l.propertyType,
          photo: l.photos[0] ?? null,
          tags: l.tags,
          petFriendly: l.petFriendly,
          utilitiesIncluded: l.utilitiesIncluded,
          parkingIncluded: l.parkingIncluded,
          minStayMonths: l.minStay,
          availableFrom: isoDate(l.availableFrom),
          rating: l.ratingCount > 0 && l.ratingAvg !== undefined ? { average: l.ratingAvg, count: l.ratingCount } : null,
          approximateLocation: l.lat !== undefined && l.lng !== undefined ? { lat: l.lat, lng: l.lng } : null,
        })),
        page: res.page,
        pageSize: res.pageSize,
        total: res.total,
        totalIsApproximate: res.approximate,
        hasMore: res.hasMore,
      },
      { cache: CACHE_PUBLIC }
    );
  } catch (err) {
    console.error("[api/v1/search]", err instanceof Error ? err.message : err);
    return apiError(502, "upstream_error", "Search failed. Please try again.");
  }
}
