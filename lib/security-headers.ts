/**
 * HTTP security headers for every response (04-backend-audit H2), used by
 * next.config.ts. Kept here so they are unit-tested.
 *
 * The enforced Content-Security-Policy only sets `frame-ancestors 'self'`, which
 * stops other sites from framing Getaway (clickjacking). The full policy below is
 * sent as Content-Security-Policy-Report-Only: browsers log what it would block
 * without blocking anything. Promote it to enforced once a production run shows
 * no unexpected reports.
 */
export type HeaderEntry = { key: string; value: string };

const origin = (value: string | undefined) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.origin
      : null;
  } catch {
    return null;
  }
};

/** Convex deployment origins: the client origin, its websocket and the HTTP actions site. */
export function convexOrigins(convexUrl: string | undefined): string[] {
  const client = origin(convexUrl);
  if (!client) return ["https://*.convex.cloud", "wss://*.convex.cloud", "https://*.convex.site"];
  const host = new URL(client).host;
  const site = host.endsWith(".convex.cloud")
    ? `https://${host.replace(/\.convex\.cloud$/, ".convex.site")}`
    : null;
  return [client, `wss://${host}`, ...(site ? [site] : [])];
}

export function reportOnlyCsp(env: {
  convexUrl?: string;
  convexSiteUrl?: string;
  rocketSignUiUrl?: string;
}): string {
  const convex = [...convexOrigins(env.convexUrl), origin(env.convexSiteUrl)]
    .filter((value): value is string => Boolean(value));
  const rocket = origin(env.rocketSignUiUrl);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
    "frame-ancestors": ["'self'"],
    // Next inlines bootstrap scripts; Turnstile loads its widget script.
    "script-src": ["'self'", "'unsafe-inline'", "https://challenges.cloudflare.com"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https://*.tile.openstreetmap.org",
      "https://images.unsplash.com",
      "https://images.pexels.com",
      "https://*.convex.cloud",
      "https://*.convex.site",
      "https://image.mux.com",
    ],
    "media-src": ["'self'", "blob:", "https://videos.pexels.com", "https://stream.mux.com"],
    "font-src": ["'self'", "data:"],
    "connect-src": [
      "'self'",
      ...convex,
      "https://*.ably.io",
      "wss://*.ably.io",
      "https://*.ably-realtime.com",
      "wss://*.ably-realtime.com",
      "https://stream.mux.com",
      "https://*.mux.com",
      "https://challenges.cloudflare.com",
    ],
    "frame-src": [
      "'self'",
      "https://challenges.cloudflare.com",
      ...(rocket ? [rocket] : []),
    ],
    "form-action": ["'self'"],
    "worker-src": ["'self'", "blob:"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${[...new Set(values)].join(" ")}`)
    .join("; ");
}

export function securityHeaders(env: {
  convexUrl?: string;
  convexSiteUrl?: string;
  rocketSignUiUrl?: string;
} = {}): HeaderEntry[] {
  return [
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()",
    },
    // Allow popups (checkout and identity providers) to keep their opener.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
    { key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp(env) },
  ];
}
