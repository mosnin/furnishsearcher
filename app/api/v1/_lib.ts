import { NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";

/** Shared helpers for the public read API (ADR-008). Not a route: the leading underscore keeps it private. */

export const CACHE_PUBLIC = "public, s-maxage=60, stale-while-revalidate=300";

const BASE_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "X-Content-Type-Options": "nosniff",
};

export function json(body: unknown, init: { status?: number; cache?: string } = {}) {
  return NextResponse.json(body, {
    status: init.status ?? 200,
    headers: { ...BASE_HEADERS, "Cache-Control": init.cache ?? "no-store" },
  });
}

export function apiError(status: number, code: string, message: string) {
  return json({ error: { code, message } }, { status });
}

export function options() {
  return new NextResponse(null, { status: 204, headers: { ...BASE_HEADERS, "Access-Control-Max-Age": "86400" } });
}

/** Convex client, or null when the deployment URL is not configured. */
export function convexClient(): ConvexHttpClient | null {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url || url.includes("placeholder")) return null;
  return new ConvexHttpClient(url);
}

/** Absolute base URL: the configured site URL, or the request origin when none is set. */
export function baseUrl(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  return (configured || new URL(req.url).origin).replace(/\/$/, "");
}

export const LISTING_ID_RE = /^[a-z0-9]{16,64}$/;

/** ISO date (YYYY-MM-DD) for a UTC-midnight epoch-ms value. */
export const isoDate = (ms: number | undefined) =>
  typeof ms === "number" && Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
