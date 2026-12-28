import { NextResponse, type NextRequest } from "next/server";
import previousLinks from "@/vercel-preview/previous-links.json";
import { verifySession } from "@/vercel-preview/session";

export async function proxy(request: NextRequest) {
  // Keep links from the first published walkthrough usable with the live catalog.
  const parts = request.nextUrl.pathname.split("/");
  if (parts[1] === "listings" || parts[1] === "landlords") {
    const oldId = parts[2];
    if (!Object.hasOwn(previousLinks, oldId)) return NextResponse.next();
    parts[2] = previousLinks[oldId as keyof typeof previousLinks];
    const next = request.nextUrl.clone();
    next.pathname = parts.join("/");
    return NextResponse.redirect(next);
  }
  const session = await verifySession(request);
  if (session) return NextResponse.next();
  const url = new URL("/sign-in", request.url);
  url.searchParams.set(
    "redirect",
    request.nextUrl.pathname + request.nextUrl.search,
  );
  return NextResponse.redirect(url);
}
export const config = {
  matcher: [
    "/listings/:path*",
    "/landlords/:path*",
    "/dashboard/:path*",
    "/onboarding/:path*",
    "/account/security",
  ],
};
