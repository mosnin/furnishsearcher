/**
 * Where to go after signing in. Accepts only same-origin relative paths: it must
 * start with a single "/", and may not contain a backslash or control characters
 * (which browsers may normalize into a protocol-relative URL). Anything else falls
 * back, so a crafted `?redirect=` can never send someone to another site.
 */
export function safeReturnTo(
  value: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (typeof value !== "string" || value.length > 2048) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, "https://globe.invalid");
    if (url.origin !== "https://globe.invalid") return fallback;
    // Never bounce back into the auth pages themselves.
    if (/^\/(sign-in|sign-up)(\/|$)/.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
