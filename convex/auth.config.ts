// Clerk -> Convex JWT validation. In Clerk, create a JWT template named "convex"
// and set CLERK_JWT_ISSUER_DOMAIN in the Convex dashboard (e.g. https://clerk.example.com).
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};
