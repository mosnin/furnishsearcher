import { api } from "@/convex/_generated/api";
import {
  buildSearchUrl,
  normalizeSearch,
  parseSearchParams,
  type SearchFilters,
} from "@/lib/search";
import { isUserError } from "@/convex/lib/errors";
import { errorMessage } from "@/lib/errors";
import { convexClient, rateLimited } from "../_lib/convex";
import {
  CACHE_PUBLIC,
  MAX_QUERY_LENGTH,
  apiError,
  baseUrl,
  json,
  options,
} from "../_lib/http";
import { chipsFor, parseIntent } from "../_lib/intent";
import { searchResult } from "../_lib/shape";

export const OPTIONS = options;

const PAGE_SIZE = 24;
const MAX_CURSOR = 2000;

/**
 * GET /api/v1/search?q=<text>&<filters>&cursor=<cursor>
 *
 * `q` is read into filters (see /api/v1/intent); any of the `/search` page's
 * own query parameters (city, state, maxPrice, bedrooms, moveIn, moveOut, ...)
 * may be given as well and win over what `q` implies. Returns one page of
 * public listings, newest first unless `sort` says otherwise.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  if (q.length > MAX_QUERY_LENGTH)
    return apiError(
      400,
      "invalid_query",
      `Parameter q must be at most ${MAX_QUERY_LENGTH} characters.`,
    );
  const cursor = params.get("cursor") || null;
  if (cursor && cursor.length > MAX_CURSOR)
    return apiError(400, "invalid_cursor", "Parameter cursor is not valid.");

  let filters: SearchFilters;
  try {
    const structured = new URLSearchParams(params);
    structured.delete("q");
    structured.delete("cursor");
    const explicit = parseSearchParams(structured);
    const implied = q ? parseIntent(q).filters : {};
    filters = normalizeSearch({ ...implied, ...definedOnly(explicit) });
  } catch (error) {
    return apiError(
      400,
      "invalid_filters",
      errorMessage(error, "The search filters are not valid."),
    );
  }

  const client = convexClient();
  if (!client)
    return apiError(503, "unavailable", "Search is not available right now.");

  try {
    const limited = await rateLimited(client, request);
    if (limited) return limited;
    const result = await client.query(api.search.listings, {
      ...filters,
      paginationOpts: { cursor, numItems: PAGE_SIZE },
    });
    const base = baseUrl(request);
    return json(
      {
        query: q || null,
        filters,
        chips: chipsFor(filters),
        searchUrl: `${base}${buildSearchUrl(filters)}`,
        results: result.page.map((row) => searchResult(row, base)),
        nextCursor: result.isDone ? null : result.continueCursor,
      },
      { cache: CACHE_PUBLIC },
    );
  } catch (error) {
    if (isUserError(error))
      return apiError(
        400,
        "invalid_filters",
        errorMessage(error, "The search filters are not valid."),
      );
    console.error(
      "[api/v1/search]",
      error instanceof Error ? error.message : error,
    );
    return apiError(502, "upstream_error", "Search failed. Please try again.");
  }
}

/** `parseSearchParams` always sets `sort`; keep only what the caller sent. */
function definedOnly(filters: SearchFilters): SearchFilters {
  const out: SearchFilters = {};
  for (const [key, value] of Object.entries(filters) as [
    keyof SearchFilters,
    unknown,
  ][]) {
    if (value === undefined) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    if (key === "sort" && value === "newest") continue;
    (out as Record<string, unknown>)[key] = value;
  }
  return out;
}
