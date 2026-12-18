import { loadPublicListing, LISTING_ID } from "@/lib/seo/listing";
import { convexClient, rateLimited } from "../../_lib/convex";
import {
  CACHE_PUBLIC,
  apiError,
  baseUrl,
  json,
  options,
} from "../../_lib/http";
import { listingDetail } from "../../_lib/shape";

export const OPTIONS = options;

/** GET /api/v1/listings/:id. The public listing, or 404 for anything not public. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!LISTING_ID.test(id))
    return apiError(404, "not_found", "Listing not found.");
  const client = convexClient();
  if (!client)
    return apiError(
      503,
      "unavailable",
      "Listings are not available right now.",
    );
  try {
    const limited = await rateLimited(client, request);
    if (limited) return limited;
  } catch (error) {
    console.error(
      "[api/v1/listings]",
      error instanceof Error ? error.message : error,
    );
    return apiError(
      502,
      "upstream_error",
      "Could not load the listing. Please try again.",
    );
  }
  const load = await loadPublicListing(id);
  if (load.status === "missing")
    return apiError(404, "not_found", "Listing not found.");
  if (load.status === "unknown")
    return apiError(
      502,
      "upstream_error",
      "Could not load the listing. Please try again.",
    );
  return json(listingDetail(load.listing, baseUrl(request)), {
    cache: CACHE_PUBLIC,
  });
}
