type PreviewEnvironment = {
  NODE_ENV?: string;
  LOCAL_PREVIEW_ENABLED?: string;
  LOCAL_PREVIEW_ORIGIN?: string;
  LOCAL_PREVIEW_ACCOUNT_FILE?: string;
  NEXT_PUBLIC_CONVEX_URL?: string;
  NEXT_PUBLIC_CONVEX_SITE_URL?: string;
};

const loopbackHttp = (value: string | undefined, hosts: string[]) => {
  const url = new URL(value ?? "");
  return (
    url.protocol === "http:" &&
    hosts.includes(url.hostname) &&
    !url.username &&
    !url.password
  );
};

/** The account file must be a plain relative path inside the app (no `..`). */
const safeAccountFile = (value: string | undefined) =>
  Boolean(value) &&
  !value!.startsWith("/") &&
  !value!.includes("..") &&
  /^[\w./-]+\.json$/.test(value!);

export function localPreviewEnabled(env: PreviewEnvironment): boolean {
  try {
    const origin = new URL(env.LOCAL_PREVIEW_ORIGIN ?? "");
    return (
      env.NODE_ENV === "development" &&
      env.LOCAL_PREVIEW_ENABLED === "1" &&
      loopbackHttp(env.LOCAL_PREVIEW_ORIGIN, ["127.0.0.1", "localhost"]) &&
      origin.pathname === "/" &&
      !origin.search &&
      !origin.hash &&
      loopbackHttp(env.NEXT_PUBLIC_CONVEX_URL, ["127.0.0.1"]) &&
      loopbackHttp(env.NEXT_PUBLIC_CONVEX_SITE_URL, ["127.0.0.1"]) &&
      safeAccountFile(env.LOCAL_PREVIEW_ACCOUNT_FILE)
    );
  } catch {
    return false;
  }
}

export function localPreviewRequestAllowed(
  env: PreviewEnvironment,
  headers: Headers,
): boolean {
  if (!localPreviewEnabled(env)) return false;
  const expected = new URL(env.LOCAL_PREVIEW_ORIGIN!).origin;
  return (
    headers.get("host") === new URL(expected).host &&
    headers.get("origin") === expected &&
    (!headers.has("x-forwarded-host") ||
      headers.get("x-forwarded-host") === new URL(expected).host) &&
    (!headers.has("sec-fetch-site") ||
      headers.get("sec-fetch-site") === "same-origin")
  );
}

/** Only the reserved preview addresses the launcher creates may be used. */
export const reservedPreviewEmail = (email: unknown): email is string =>
  typeof email === "string" &&
  /^globe-preview-[a-z0-9-]+@example\.test$/.test(email);
