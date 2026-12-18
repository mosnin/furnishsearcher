// Scripts that signed in to the hosted development deployment with a Clerk-issued
// JWT. Clerk is gone (docs/auth.md), and Better Auth's dev code capture refuses
// cloud deployments by design, so these flows cannot sign in any more. They stop
// here with a pointer instead of failing deep inside a missing package.

/** Exits with a clear message. Never returns. */
export function retiredClerkScript(name) {
  console.error(
    [
      `${name}: retired with the Clerk sign-in.`,
      "It used a Clerk development session against the hosted deployment, which Better Auth replaces.",
      'See docs/auth.md, "Retired Clerk scripts", for what replaces it and where the original lives.',
    ].join("\n"),
  );
  process.exit(1);
}
