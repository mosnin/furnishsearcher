/**
 * Cloudflare Turnstile server-side verification (ADR-007).
 * Uses fetch, so call it only from actions. Returns true when
 * TURNSTILE_SECRET_KEY is unset (dev/preview) so forms keep working.
 */
export async function verifyTurnstile(token: string | undefined, ip?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token || token.length > 4096) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    console.error("[turnstile] verify failed", err instanceof Error ? err.message : err);
    return false;
  }
}

export function turnstileEnabled() {
  return !!process.env.TURNSTILE_SECRET_KEY;
}
