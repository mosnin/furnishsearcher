import "server-only";
import { cache } from "react";
import { fetchQuery } from "convex/nextjs";
import { auth } from "@clerk/nextjs/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ListingDetail } from "@/components/listing/types";

export type ListingLoad =
  | { status: "ok"; listing: ListingDetail }
  /** Definitely not visible to this viewer: render a 404. */
  | { status: "missing" }
  /** Backend unreachable or auth unknown: let the client render and fetch live. */
  | { status: "unknown" };

const ID_RE = /^[a-z0-9]{10,64}$/;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

/** One fetch per request, shared by generateMetadata and the page. */
export const loadListing = cache(async (id: string): Promise<ListingLoad> => {
  if (!ID_RE.test(id)) return { status: "missing" };
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) return { status: "unknown" };

  // Owners and admins can see non-active listings, so pass the viewer's token when there is one.
  let token: string | undefined;
  let authKnown = true;
  try {
    const session = await auth();
    if (session.userId) token = (await session.getToken({ template: "convex" })) ?? undefined;
    if (session.userId && !token) authKnown = false;
  } catch {
    authKnown = false;
  }

  try {
    const listing = await withTimeout(fetchQuery(api.listings.getById, { id: id as Id<"listings"> }, token ? { token } : {}), 4000);
    if (listing === null) return authKnown ? { status: "missing" } : { status: "unknown" };
    return { status: "ok", listing: listing as unknown as ListingDetail };
  } catch (err) {
    // A malformed id fails argument validation: that is a 404, not an outage.
    if (/ArgumentValidationError|does not match validator|Invalid ID|not a valid ID/i.test(String(err))) return { status: "missing" };
    return { status: "unknown" };
  }
});
