import { userError } from "./errors";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const TURNSTILE_REQUIRED = "Complete the verification check and try again.";

/** Whether the server asks for a Turnstile token (TURNSTILE_SECRET_KEY is set). */
export function turnstileRequired() {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

/**
 * Verifies a Cloudflare Turnstile token in an action. With no
 * TURNSTILE_SECRET_KEY the check is off and any call passes (local and preview
 * deployments). With a secret, a missing, rejected or unverifiable token throws
 * a user error. The token is single use, so a retry needs a fresh widget token.
 * Returns whether a token was actually verified.
 */
export async function verifyTurnstile(token: string | undefined) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return false;
  const response = token?.trim();
  if (!response || response.length > 2048) throw userError(TURNSTILE_REQUIRED);
  let ok = false;
  try {
    const result = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response }).toString(),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    const data = (await result.json()) as { success?: unknown };
    ok = result.ok && data.success === true;
  } catch {
    ok = false;
  }
  if (!ok) throw userError(TURNSTILE_REQUIRED);
  return true;
}
