// This private asset is available only to the existing Getaway preview build.
// The CLI license stays on the operator's machine. Never return a storage URL.
import { createRemoteJWKSet, jwtVerify } from "jose";
import { httpAction } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { globePreview } from "./lib/globePreview";

const owner = "mosnins-projects";
const project = "furnishsearcher";
const issuers = ["https://oidc.vercel.com/" + owner, "https://oidc.vercel.com"];
const headers = { "Cache-Control": "private, no-store" };

export const buildAsset = httpAction(async (ctx, request) => {
  const file = new URL(request.url).pathname === "/build/getaway-outline"
    ? process.env.GETAWAY_PREVIEW_OUTLINE_FILE
    : process.env.GETAWAY_PREVIEW_PICKER_FILE;
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const deny = () => new Response(null, { status: 403, headers });
  if (!globePreview || !file || !token || token.length > 8192) return deny();
  for (const issuer of issuers) {
    try {
      const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
      const { payload } = await jwtVerify(token, keys, {
        issuer, audience: "https://vercel.com/" + owner,
        subject: "owner:" + owner + ":project:" + project + ":environment:preview",
        algorithms: ["RS256"], requiredClaims: ["exp", "iat"],
      });
      if (payload.owner !== owner || payload.project !== project || payload.environment !== "preview") return deny();
    } catch {
      continue;
    }
    const archive = await ctx.storage.get(file as Id<"_storage">);
    if (!archive) return deny();
    return new Response(archive, { headers: { ...headers, "Content-Type": "application/octet-stream" } });
  }
  return deny();
});
