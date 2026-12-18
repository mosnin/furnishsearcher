/**
 * Shared helpers for the public read API under `/api/v1` (area F2). The leading
 * underscore keeps this folder out of routing.
 *
 * - Read-only CORS: any origin may GET; nothing carries cookies or credentials.
 * - Errors are `{ error: { code, message } }` with a stable `code`.
 */
export const CACHE_PUBLIC = "public, s-maxage=60, stale-while-revalidate=300";
export const CACHE_PURE = "public, s-maxage=3600, stale-while-revalidate=86400";

const BASE_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "X-Content-Type-Options": "nosniff",
};

export function json(
  body: unknown,
  init: {
    status?: number;
    cache?: string;
    headers?: Record<string, string>;
  } = {},
) {
  return Response.json(body, {
    status: init.status ?? 200,
    headers: {
      ...BASE_HEADERS,
      "Cache-Control": init.cache ?? "no-store",
      ...init.headers,
    },
  });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  headers?: Record<string, string>,
) {
  return json({ error: { code, message } }, { status, headers });
}

export function options() {
  return new Response(null, {
    status: 204,
    headers: { ...BASE_HEADERS, "Access-Control-Max-Age": "86400" },
  });
}

/** Absolute origin for links in responses: the configured site, else the request's. */
export function baseUrl(request: Request, env = process.env): string {
  const configured = env.NEXT_PUBLIC_SITE_URL || env.NEXT_PUBLIC_APP_URL;
  return (configured || new URL(request.url).origin).replace(/\/+$/, "");
}

/** YYYY-MM-DD for a UTC-midnight epoch-ms value. */
export function isoDate(ms: number | undefined | null) {
  return typeof ms === "number" && Number.isFinite(ms)
    ? new Date(ms).toISOString().slice(0, 10)
    : null;
}

export const MAX_QUERY_LENGTH = 300;
