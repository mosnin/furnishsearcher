import { NextResponse, type NextRequest } from "next/server";
import previousLinks from "@/vercel-preview/previous-links.json";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Optimistic redirect for signed-out visitors: checks only that a session cookie is
 * present. Convex functions do the real authorization on every call (02 section 5.5).
 */
export function proxy(request: NextRequest) {
  const parts = request.nextUrl.pathname.split("/");
  if (parts[1] === "listings" || parts[1] === "landlords") {
    const original = parts[2];
    if (process.env.NEXT_PUBLIC_GLOBE_PREVIEW !== "1" || !Object.hasOwn(previousLinks, original))
      return NextResponse.next();
    parts[2] = previousLinks[original as keyof typeof previousLinks];
    const next = request.nextUrl.clone();
    next.pathname = parts.join("/");
    return NextResponse.redirect(next);
  }
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/sign-in", request.url);
  url.searchParams.set(
    "redirect",
    request.nextUrl.pathname + request.nextUrl.search,
  );
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/listings/:path*", "/landlords/:path*", "/dashboard/:path*", "/onboarding/:path*", "/account/security"],
};
