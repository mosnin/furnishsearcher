import { createLocalJWKSet, jwtVerify } from "jose";
import { PROXY_SECRET_HEADER, trustedAuthRequest } from "../../lib/auth-proxy";

// A hosting identity can attest the proxy's IP header, never a user's identity.
// Only Better Auth can issue sessions. Fetch keys from a fixed, trusted issuer.
const issuer = "https://oidc.vercel.com/mosnins-projects";
const subject = "owner:mosnins-projects:project:furnishsearcher:environment:preview";

export async function previewProxyRequest(request: Request) {
  const token = request.headers.get(PROXY_SECRET_HEADER);
  if (token && token.length < 8192 && token.startsWith("eyJ")) {
    try {
      const response = await fetch(issuer + "/.well-known/jwks", {redirect:"error"});
      if (!response.ok) return trustedAuthRequest(request, {});
      await jwtVerify(token, createLocalJWKSet(await response.json()), {
        issuer, subject, algorithms: ["RS256"],
        audience: "https://vercel.com/mosnins-projects",
        requiredClaims: ["exp", "iat", "deployment_id"],
      });
      return trustedAuthRequest(request, {AUTH_PROXY_SECRET:token});
    } catch {
      // An unverified caller has no authority to set the visitor address.
    }
  }
  return trustedAuthRequest(request, {});
}
