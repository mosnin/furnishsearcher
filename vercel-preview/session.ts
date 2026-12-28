// This preview is signed out. Never forward a visitor's request to a live service.
export async function GET(request: Request) {
  if (new URL(request.url).pathname === "/api/auth/get-session") {
    return Response.json(null,{headers:{"Cache-Control":"no-store"}});
  }
  return new Response(null,{status:404});
}
export async function POST() {
  return Response.json({message:"Sign-in is unavailable in this read-only demo."},{status:403});
}
