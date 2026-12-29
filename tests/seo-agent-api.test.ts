import { convexTest } from "convex-test";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { seedPublishedFixtures } from "./helpers/publication";

/**
 * Area F2: listing SEO, robots and sitemap, and the `/api/v1` agent API.
 * Convex calls from Next (`fetchQuery`, `ConvexHttpClient`) are routed into a
 * real convex-test backend, so handlers are exercised against the real queries.
 */
const backend = vi.hoisted(() => ({
  query: null as null | ((ref: unknown, args: unknown) => Promise<unknown>),
  mutation: null as null | ((ref: unknown, args: unknown) => Promise<unknown>),
}));
vi.mock("convex/nextjs", () => ({
  fetchQuery: (ref: unknown, args: unknown) => backend.query!(ref, args),
}));
vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    query(ref: unknown, args: unknown) {
      return backend.query!(ref, args);
    }
    mutation(ref: unknown, args: unknown) {
      return backend.mutation!(ref, args);
    }
  },
}));

// There is no vitest alias config; map the "@/" imports these modules use.
vi.mock("@/convex/_generated/api", () => vi.importActual("../convex/_generated/api"));
vi.mock("@/convex/lib/errors", () => vi.importActual("../convex/lib/errors"));
vi.mock("@/lib/auth-proxy", () => vi.importActual("../lib/auth-proxy"));
vi.mock("@/lib/cities", () => vi.importActual("../lib/cities"));
vi.mock("@/lib/errors", () => vi.importActual("../lib/errors"));
vi.mock("@/lib/legal", () => vi.importActual("../lib/legal"));
vi.mock("@/lib/intent", () => vi.importActual("../lib/intent"));
vi.mock("@/lib/locations", () => vi.importActual("../lib/locations"));
vi.mock("@/lib/search", () => vi.importActual("../lib/search"));
vi.mock("@/lib/search-options", () => vi.importActual("../lib/search-options"));
vi.mock("@/lib/seo/listing", () => vi.importActual("../lib/seo/listing"));
vi.mock("@/lib/seo/robots", () => vi.importActual("../lib/seo/robots"));
vi.mock("@/lib/seo/site", () => vi.importActual("../lib/seo/site"));
vi.mock("@/lib/seo/sitemap", () => vi.importActual("../lib/seo/sitemap"));
// The visible listing page is a client component with its own live data.
vi.mock("../app/listings/[id]/listing-client", () => ({ default: () => null }));

import { agentApiKey, PER_VISITOR, SHARED } from "../convex/agentApi";
import { consumeRef } from "../app/api/v1/_lib/convex";
import {
  listingJsonLd,
  listingMetadata,
  loadPublicListing,
  LISTING_FETCH_TIMEOUT_MS,
} from "../lib/seo/listing";
import { serializeJsonLd, siteUrl, clip } from "../lib/seo/site";
import { DISALLOWED, robotsRules } from "../lib/seo/robots";
import {
  listingEntries,
  sitemapEntries,
  STATIC_ROUTES,
} from "../lib/seo/sitemap";
import robots from "../app/robots";
import { generateMetadata } from "../app/listings/[id]/page";
import { ListingJsonLd } from "../app/listings/[id]/listing-json-ld";
import { siteJsonLd } from "../components/seo/site-json-ld";
import * as searchRoute from "../app/api/v1/search/route";
import * as intentRoute from "../app/api/v1/intent/route";
import * as listingRoute from "../app/api/v1/listings/[id]/route";
import { parseIntent } from "../app/api/v1/_lib/intent";

const modules = import.meta.glob("../convex/**/*.ts"),
  now = Date.UTC(2026, 9, 26),
  SECRET = "f2-proxy-secret-for-tests",
  SITE = "https://globe.example.test",
  STREET = "418 Private Street Apt 7",
  ZIP = "78704";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://f2-test.convex.cloud");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", SITE);
  vi.stubEnv("AUTH_PROXY_SECRET", SECRET);
  vi.stubEnv("AUTH_CLIENT_IP_HEADER", "");
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  backend.query = backend.mutation = null;
});

async function world() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db.insert("users", {
      authUserId: "f2-owner",
      role: "landlord",
      name: "Maya Chen",
      email: "f2-owner@example.test",
      createdAt: now,
    });
    const listing = (title: string, extra: Record<string, unknown> = {}) =>
      ctx.db.insert("listings", {
        landlordId: owner,
        title,
        description:
          "A bright loft two blocks from South Congress </script><script>alert(1)</script>",
        address: STREET,
        zip: ZIP,
        city: "Austin",
        state: "TX",
        mapLatitude: 30.2468,
        mapLongitude: -97.7513,
        price: 2650,
        bedrooms: 1,
        bathrooms: 1,
        propertyType: "Apartment",
        amenities: ["WiFi", "Washer"],
        photos: [],
        petFriendly: true,
        parkingIncluded: true,
        utilitiesIncluded: false,
        availableFrom: Date.UTC(2026, 11, 20),
        minStay: 1,
        maxOccupancy: 2,
        status: "active",
        views: 0,
        createdAt: now,
        ...extra,
      });
    const live = await listing("Sunlit South Congress loft");
    const older = await listing("Mueller garden studio", {
      createdAt: now - 1000,
    });
    const draft = await listing("Unpublished draft", { status: "pending" });
    return { owner, live, older, draft };
  });
  await seedPublishedFixtures(t);
  // Untyped bridge: the Next helpers pass their own typed references through.
  const run = t as unknown as Record<
    "query" | "mutation",
    (ref: unknown, args: unknown) => Promise<unknown>
  >;
  backend.query = (ref, args) => run.query(ref, args);
  backend.mutation = (ref, args) => run.mutation(ref, args);
  return { t, ids };
}

const req = (path: string, init: RequestInit = {}) =>
  new Request(`${SITE}${path}`, {
    ...init,
    headers: { "x-real-ip": "203.0.113.9", ...(init.headers ?? {}) },
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe("agentApi rate limit", () => {
  const hash = "a".repeat(64);
  it("gives a per-visitor key only to callers that present the proxy secret", () => {
    expect(agentApiKey({ clientKey: hash, proxySecret: SECRET }, SECRET)).toEqual(
      { key: `api:v1:ip:${hash}`, limit: PER_VISITOR },
    );
    for (const args of [
      { clientKey: hash, proxySecret: "wrong-secret-of-other-length" },
      { clientKey: hash, proxySecret: SECRET.replace(/.$/, "x") },
      { clientKey: hash },
      { clientKey: "203.0.113.9", proxySecret: SECRET },
      { proxySecret: SECRET },
    ])
      expect(agentApiKey(args, SECRET)).toEqual({
        key: "api:v1:shared",
        limit: SHARED,
      });
    expect(agentApiKey({ clientKey: hash, proxySecret: "" }, "")).toEqual({
      key: "api:v1:shared",
      limit: SHARED,
    });
  });

  it("allows 60 calls a minute per visitor, then answers with a retry delay", async () => {
    const { t } = await world();
    const args = { clientKey: hash, proxySecret: SECRET };
    for (let i = 0; i < PER_VISITOR.max; i++)
      expect(await t.mutation(consumeRef, args)).toEqual({
        allowed: true,
        retryAfterSeconds: 0,
      });
    const denied = await t.mutation(consumeRef, args);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(denied.retryAfterSeconds).toBeLessThanOrEqual(60);
    // Another visitor is unaffected; a spoofed key lands in the shared bucket.
    expect(
      (await t.mutation(consumeRef, { clientKey: "b".repeat(64), proxySecret: SECRET }))
        .allowed,
    ).toBe(true);
    expect(
      (await t.mutation(consumeRef, { clientKey: hash, proxySecret: "nope" }))
        .allowed,
    ).toBe(true);
    const keys = await t.run(async (ctx) =>
      (await ctx.db.query("rateLimits").collect()).map((r) => r.key).sort(),
    );
    expect(keys).toEqual(
      [`api:v1:ip:${hash}`, `api:v1:ip:${"b".repeat(64)}`, "api:v1:shared"].sort(),
    );
    vi.setSystemTime(now + 60_000);
    expect((await t.mutation(consumeRef, args)).allowed).toBe(true);
  });
});

describe("publicOwnerListings.sitemap", () => {
  it("lists only publicly visible listings, newest first, with id and date only", async () => {
    const { t, ids } = await world();
    await t.run((ctx) => ctx.db.patch(ids.older, { moderationHold: true }));
    const page = await t.query(api.publicOwnerListings.sitemap, {
      paginationOpts: { cursor: null, numItems: 10 },
    });
    expect(page.page).toEqual([{ id: ids.live, createdAt: now }]);
    await t.run((ctx) => ctx.db.patch(ids.older, { moderationHold: false }));
    const both = await t.query(api.publicOwnerListings.sitemap, {
      paginationOpts: { cursor: null, numItems: 10_000 },
    });
    expect(both.page.map((r) => r.id)).toEqual([ids.live, ids.older]);
  });
});

describe("listing SEO", () => {
  it("loads anonymous public listings and treats drafts and bad ids as missing", async () => {
    const { ids } = await world();
    const ok = await loadPublicListing(ids.live);
    expect(ok.status).toBe("ok");
    expect((await loadPublicListing(ids.draft)).status).toBe("missing");
    expect((await loadPublicListing("abc123")).status).toBe("missing");
    expect((await loadPublicListing("../../etc/passwd")).status).toBe("missing");
  });

  it("reports an outage or a slow backend as unknown, not missing", async () => {
    backend.query = () => Promise.reject(new Error("fetch failed"));
    expect((await loadPublicListing("k17abcdefghijklmnop1")).status).toBe(
      "unknown",
    );
    backend.query = () => new Promise(() => {});
    const pending = loadPublicListing("k17abcdefghijklmnop2");
    vi.advanceTimersByTime(LISTING_FETCH_TIMEOUT_MS + 1);
    expect((await pending).status).toBe("unknown");
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    expect((await loadPublicListing("k17abcdefghijklmnop3")).status).toBe(
      "unknown",
    );
  });

  it("builds a title, description and canonical URL from the listing", async () => {
    const { ids } = await world();
    const meta = await generateMetadata(params(ids.live));
    expect(meta.title).toBe("Sunlit South Congress loft in Austin, TX");
    expect(String(meta.description)).toMatch(
      /^Apartment in Austin, TX\. 1 bedroom, 1 bathroom, \$2,650 per month\./,
    );
    expect(String(meta.description).length).toBeLessThanOrEqual(160);
    expect(meta.alternates?.canonical).toBe(`${SITE}/listings/${ids.live}`);
    expect(JSON.stringify(meta)).not.toContain(STREET);
    expect(JSON.stringify(meta)).not.toContain(ZIP);

    const draft = await generateMetadata(params(ids.draft));
    expect(draft.robots).toEqual({ index: false, follow: false });
    expect(draft.title).toBe("Furnished monthly rental");
    expect(JSON.stringify(draft)).not.toContain("Unpublished draft");
    // An outage does not de-index the page.
    expect(listingMetadata({ status: "unknown" }, ids.live).robots).toBeUndefined();
  });

  it("renders JSON-LD with the city but never the street, ZIP or map position", async () => {
    const { ids } = await world();
    const html = renderToStaticMarkup(await ListingJsonLd({ id: ids.live }));
    expect(html.startsWith('<script type="application/ld+json">')).toBe(true);
    const body = html.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    expect(body).not.toMatch(/<\/script|<script/i);
    const data = JSON.parse(body);
    expect(data["@type"]).toBe("Offer");
    expect(data.priceSpecification).toMatchObject({ price: 2650, unitCode: "MON" });
    expect(data.itemOffered.address).toEqual({
      "@type": "PostalAddress",
      addressLocality: "Austin",
      addressRegion: "TX",
      addressCountry: "US",
    });
    expect(data.itemOffered.description).toContain("</script>");
    for (const secret of [STREET, ZIP, "30.2468", "-97.7513", "streetAddress", "postalCode", "geo"])
      expect(body).not.toContain(secret);
    expect(
      renderToStaticMarkup(await ListingJsonLd({ id: ids.draft })),
    ).toBe("");
  });

  it("escapes markup-breaking characters in JSON-LD", () => {
    const text = serializeJsonLd({ a: "</script><b>&\u2028\u2029" });
    expect(text).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(text)).toEqual({ a: "</script><b>&\u2028\u2029" });
    expect(clip("a".repeat(10), 5)).toHaveLength(5);
  });

  it("describes the site as an Organization and a WebSite with search", () => {
    const graph = siteJsonLd()["@graph"] as Record<string, unknown>[];
    expect(graph.map((node) => node["@type"])).toEqual(["Organization", "WebSite"]);
    expect(JSON.stringify(graph)).toContain(
      `${SITE}/search?location={search_term_string}`,
    );
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: "https://x.test/" })).toBe("https://x.test");
  });

  it("keeps JSON-LD offers free of seller claims and private fields", async () => {
    const { t, ids } = await world();
    const listing = (await t.query(api.listings.getById, { id: ids.live }))!;
    const data = listingJsonLd(listing);
    expect(data).not.toHaveProperty("offeredBy");
    expect(data.availabilityStarts).toBe("2026-12-20");
  });
});

describe("robots and sitemap", () => {
  it("disallows private areas and points at the sitemap", () => {
    const rules = robots();
    const rule = Array.isArray(rules.rules) ? rules.rules[0] : rules.rules;
    for (const path of [
      "/dashboard",
      "/account",
      "/onboarding",
      "/api",
      "/billing",
      "/local-preview",
    ])
      expect(rule.disallow).toContain(path);
    expect(rule.allow).toContain("/api/v1/");
    expect(rules.sitemap).toBe(`${SITE}/sitemap.xml`);
    expect(robotsRules("https://a.test").host).toBe("https://a.test");
    expect(DISALLOWED).toContain("/qa");
  });

  it("lists static pages, city searches and public listings, without draft legal pages", async () => {
    const { ids } = await world();
    const { ConvexHttpClient } = await import("convex/browser");
    const listings = await listingEntries(new ConvexHttpClient("x"));
    expect(listings.map((l) => l.id)).toEqual([ids.live, ids.older]);
    const entries = sitemapEntries(SITE, listings, new Date(now));
    const urls = entries.map((e) => e.url);
    expect(urls).toContain(`${SITE}/listings/${ids.live}`);
    expect(urls).not.toContain(`${SITE}/listings/${ids.draft}`);
    expect(urls).toContain(`${SITE}/search?city=Austin&amp;state=TX`);
    expect(urls).toContain(`${SITE}/search?city=Cape%20Town&amp;state=South%20Africa`);
    expect(urls.filter((u) => /&(?!amp;)/.test(u))).toEqual([]);
    expect(urls.some((u) => /referral|dashboard|account|\/qa/.test(u))).toBe(false);
    expect(STATIC_ROUTES.map((r) => r.path)).toContain("/privacy");
    expect(STATIC_ROUTES.map((r) => r.path)).toContain("/waitlist");
    // Draft legal pages stay out until counsel approves them (D9).
    for (const draft of [
      "/host-terms",
      "/community-guidelines",
      "/nondiscrimination",
      "/cancellation-policy",
      "/copyright",
    ])
      expect(STATIC_ROUTES.map((r) => r.path)).not.toContain(draft);
  });

  it("serves the static sitemap when the backend fails", async () => {
    expect(await listingEntries(null)).toEqual([]);
    expect(
      await listingEntries({
        query: () => Promise.reject(new Error("down")),
      } as never),
    ).toEqual([]);
  });
});

describe("/api/v1/intent", () => {
  it("reads a stay description into Globe filters", async () => {
    const res = await intentRoute.GET(
      req(
        "/api/v1/intent?q=" +
          encodeURIComponent("2 bedroom apartment in Austin, TX under $3,000 with parking, pet friendly"),
      ),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const body = await res.json();
    expect(body.filters).toMatchObject({
      city: "Austin",
      state: "TX",
      maxPrice: 3000,
      bedrooms: 2,
      propertyTypes: ["Apartment"],
      parkingIncluded: true,
      petFriendly: true,
    });
    expect(body.searchUrl).toMatch(new RegExp(`^${SITE}/search\\?`));
    expect(body.chips.map((c: { label: string }) => c.label)).toContain("Austin, TX");
  });

  it("accepts POST and rejects empty, long or malformed input", async () => {
    const ok = await intentRoute.POST(
      req("/api/v1/intent", {
        method: "POST",
        body: JSON.stringify({ q: "studio in Denver" }),
      }),
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect((await ok.json()).filters.city).toBe("Denver");
    for (const res of [
      await intentRoute.GET(req("/api/v1/intent")),
      await intentRoute.GET(req("/api/v1/intent?q=" + "a".repeat(301))),
      await intentRoute.POST(req("/api/v1/intent", { method: "POST", body: "{" })),
      await intentRoute.POST(
        req("/api/v1/intent", { method: "POST", body: JSON.stringify({ q: 5 }) }),
      ),
    ]) {
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toMatch(/^invalid_/);
    }
    expect((await intentRoute.OPTIONS()).status).toBe(204);
  });

  it("never guesses prices from guest counts and drops impossible ranges", () => {
    expect(parseIntent("max 2 guests in Austin").filters.maxPrice).toBeUndefined();
    expect(parseIntent("2 guests").filters.occupants).toBe(2);
    expect(parseIntent("under 2500 in Denver").filters.maxPrice).toBe(2500);
    const swapped = parseIntent("$4,000 to $1,000 in Austin").filters;
    expect(swapped.city).toBe("Austin");
    expect(parseIntent("").filters).toEqual(parseIntent("   ").filters);
  });

  it("does not read a negated feature as a wish for it", () => {
    for (const text of [
      "no pets, 1 bedroom in Austin",
      "studio in Denver without pets",
      "not pet friendly please",
      "no dogs or cats",
    ])
      expect(parseIntent(text).filters.petFriendly, text).toBeUndefined();
    expect(parseIntent("no parking needed").filters.parkingIncluded).toBeUndefined();
    expect(parseIntent("without a pool").filters.amenities).toBeUndefined();
    // A later, positive mention still counts.
    expect(parseIntent("no smoking, pets ok").filters.petFriendly).toBe(true);
    expect(parseIntent("with parking, no pets").filters).toMatchObject({
      parkingIncluded: true,
    });
    expect(parseIntent("with parking, no pets").filters.petFriendly).toBeUndefined();
  });
});

describe("/api/v1/search", () => {
  it("returns public results at city level with a next cursor", async () => {
    const { ids } = await world();
    const res = await searchRoute.GET(
      req("/api/v1/search?q=" + encodeURIComponent("apartment in Austin, TX under $3,000")),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage");
    const body = await res.json();
    expect(body.filters).toMatchObject({ city: "Austin", state: "TX", maxPrice: 3000 });
    const resultIds = body.results.map((r: { id: string }) => r.id);
    expect(resultIds).toContain(ids.live);
    expect(resultIds).not.toContain(ids.draft);
    expect(body.results[0].url).toBe(`${SITE}/listings/${body.results[0].id}`);
    const text = JSON.stringify(body);
    for (const secret of [STREET, ZIP, "30.2468", "mapLatitude", "landlordId"])
      expect(text).not.toContain(secret);
  });

  it("lets structured parameters win over text and rejects bad input", async () => {
    await world();
    const res = await searchRoute.GET(
      req("/api/v1/search?q=in%20Austin%2C%20TX&city=Denver&state=CO"),
    );
    expect((await res.json()).filters).toMatchObject({ city: "Denver", state: "CO" });
    const long = await searchRoute.GET(req("/api/v1/search?q=" + "a".repeat(301)));
    expect(long.status).toBe(400);
    const cursor = await searchRoute.GET(req("/api/v1/search?cursor=" + "c".repeat(2001)));
    expect((await cursor.json()).error.code).toBe("invalid_cursor");
    const prices = await searchRoute.GET(req("/api/v1/search?minPrice=5000&maxPrice=1000"));
    expect(prices.status).toBe(400);
    expect((await prices.json()).error.code).toBe("invalid_filters");
  });

  it("answers 429 with Retry-After once a visitor is over the limit", async () => {
    await world();
    for (let i = 0; i < PER_VISITOR.max; i++)
      expect((await searchRoute.GET(req("/api/v1/search"))).status).toBe(200);
    const limited = await searchRoute.GET(req("/api/v1/search"));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await limited.json()).error.code).toBe("rate_limited");
    // A different visitor still gets through.
    const other = await searchRoute.GET(
      req("/api/v1/search", { headers: { "x-real-ip": "198.51.100.4" } }),
    );
    expect(other.status).toBe(200);
  });

  it("reports 503 without a backend and 502 on an upstream failure", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    expect((await searchRoute.GET(req("/api/v1/search"))).status).toBe(503);
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://f2-test.convex.cloud");
    backend.mutation = () => Promise.resolve({ allowed: true, retryAfterSeconds: 0 });
    backend.query = () => Promise.reject(new Error("socket hang up at 10.0.0.1"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await searchRoute.GET(req("/api/v1/search"));
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("10.0.0.1");
    error.mockRestore();
  });
});

describe("/api/v1/listings/:id", () => {
  it("returns the public listing without the street address", async () => {
    const { ids } = await world();
    const res = await listingRoute.GET(req(`/api/v1/listings/${ids.live}`), params(ids.live));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      id: ids.live,
      title: "Sunlit South Congress loft",
      city: "Austin",
      state: "TX",
      price: 2650,
      url: `${SITE}/listings/${ids.live}`,
    });
    const text = JSON.stringify(body);
    for (const secret of [STREET, ZIP, "30.2468", "-97.7513", "f2-owner@example.test"])
      expect(text).not.toContain(secret);
  });

  it("answers 404 for drafts and malformed ids, 502 on an outage", async () => {
    const { ids } = await world();
    for (const id of [ids.draft, "abc123", "../x"]) {
      const res = await listingRoute.GET(req(`/api/v1/listings/${id}`), params(id));
      expect(res.status).toBe(404);
      expect((await res.json()).error.code).toBe("not_found");
    }
    backend.query = () => Promise.reject(new Error("fetch failed"));
    const outage = await listingRoute.GET(
      req(`/api/v1/listings/${ids.live}`),
      params(ids.live as Id<"listings">),
    );
    expect(outage.status).toBe(502);
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    expect(
      (await listingRoute.GET(req(`/api/v1/listings/${ids.live}`), params(ids.live))).status,
    ).toBe(503);
  });
});

describe("public API description", () => {
  it("keeps openapi.json in step with the routes and Globe's filter vocabulary", async () => {
    const { readFileSync, existsSync } = await import("node:fs");
    const { AMENITIES, PROPERTY_TYPES, SORT_OPTIONS } = await import(
      "../lib/search-options"
    );
    const spec = JSON.parse(
      readFileSync(new URL("../public/openapi.json", import.meta.url), "utf8"),
    );
    expect(Object.keys(spec.paths).sort()).toEqual(
      ["/api/v1/intent", "/api/v1/listings/{id}", "/api/v1/search"].sort(),
    );
    for (const path of Object.keys(spec.paths))
      expect(
        existsSync(
          new URL(
            `../app${path.replace("{id}", "[id]")}/route.ts`,
            import.meta.url,
          ),
        ),
      ).toBe(true);
    const search = spec.paths["/api/v1/search"].get.parameters as {
      name: string;
      schema: { enum?: string[]; items?: { enum?: string[] } };
    }[];
    const param = (name: string) => search.find((p) => p.name === name)!;
    expect(param("propertyType").schema.items!.enum).toEqual([...PROPERTY_TYPES]);
    expect(param("amenity").schema.items!.enum).toEqual([...AMENITIES]);
    expect(param("sort").schema.enum).toEqual([...SORT_OPTIONS]);
    const llms = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");
    expect(llms).toContain("/openapi.json");
    expect(llms).not.toMatch(/furnishfinder/i);
  });
});
