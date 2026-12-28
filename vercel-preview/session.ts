import { createRemoteJWKSet, jwtVerify } from "jose";
import { NextRequest } from "next/server";
import { issuer } from "./identity";

const keys = createRemoteJWKSet(new URL("/.well-known/jwks.json", issuer));

export async function verifySession(request: NextRequest) {
  const token = request.cookies.get("__session")?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ["RS256"],
      issuer,
      requiredClaims: ["sub", "exp", "sid", "azp"],
      clockTolerance: 5,
    });
    // Next normalizes loopback addresses to localhost before the route runs.
    const origin =
      !process.env.VERCEL && request.nextUrl.hostname === "localhost"
        ? request.nextUrl.protocol + "//" + request.headers.get("host")
        : request.nextUrl.origin;
    if (payload.azp !== origin || payload.sts === "pending") return null;
    return {
      user: { id: payload.sub },
      session: { expiresAt: new Date(payload.exp! * 1000) },
    };
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.pathname !== "/api/auth/get-session")
    return new Response(null, { status: 404 });
  return Response.json(await verifySession(request), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
