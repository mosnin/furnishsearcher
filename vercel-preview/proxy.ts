import { NextResponse, type NextRequest } from "next/server";
import { verifySession } from "@/vercel-preview/session";

export async function proxy(request: NextRequest) {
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
  matcher: ["/dashboard/:path*", "/onboarding/:path*", "/account/security"],
};
