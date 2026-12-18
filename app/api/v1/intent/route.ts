import { buildSearchUrl } from "@/lib/search";
import {
  CACHE_PURE,
  MAX_QUERY_LENGTH,
  apiError,
  baseUrl,
  json,
  options,
} from "../_lib/http";
import { parseIntent } from "../_lib/intent";

export const OPTIONS = options;

function respond(request: Request, q: string) {
  const text = q.trim();
  if (!text)
    return apiError(400, "invalid_query", "Provide the stay description in q.");
  if (text.length > MAX_QUERY_LENGTH)
    return apiError(
      400,
      "invalid_query",
      `q must be at most ${MAX_QUERY_LENGTH} characters.`,
    );
  const { filters, chips } = parseIntent(text);
  return json(
    {
      query: text,
      filters,
      chips,
      searchUrl: `${baseUrl(request)}${buildSearchUrl(filters)}`,
    },
    { cache: CACHE_PURE },
  );
}

/**
 * GET /api/v1/intent?q=<text> and POST /api/v1/intent with `{ "q": "<text>" }`.
 * Reads a stay description into search filters. No data is read or stored.
 */
export async function GET(request: Request) {
  return respond(request, new URL(request.url).searchParams.get("q") ?? "");
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(
      400,
      "invalid_body",
      'Send a JSON body like {"q": "2 bedrooms in Austin under $3,000"}.',
    );
  }
  const q = (body as { q?: unknown } | null)?.q;
  if (typeof q !== "string")
    return apiError(
      400,
      "invalid_body",
      'Send a JSON body like {"q": "2 bedrooms in Austin under $3,000"}.',
    );
  const response = respond(request, q);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
