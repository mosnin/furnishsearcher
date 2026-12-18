import { readFile } from "node:fs/promises";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { handler } from "@/lib/auth-server";
import {
  localPreviewRequestAllowed,
  reservedPreviewEmail,
} from "@/lib/local-preview";

export const runtime = "nodejs";

/**
 * Local development only: signs the browser into the reserved preview account with
 * a real email-code sign-in (the local backend captures the code; see
 * scripts/lib/auth-accounts.mjs). There is no bypass: the session is an ordinary
 * Better Auth session. 404 unless every guard in lib/local-preview.ts holds.
 */
export async function POST(request: Request) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  });
  if (!localPreviewRequestAllowed(process.env, request.headers))
    return new Response(null, { status: 404, headers });
  try {
    const { email } = JSON.parse(
      await readFile(process.env.LOCAL_PREVIEW_ACCOUNT_FILE!, "utf8"),
    );
    if (!reservedPreviewEmail(email))
      throw new Error("Reserved preview account required");
    const config = JSON.parse(
      await readFile(".convex/local/default/config.json", "utf8"),
    );
    const origin = new URL(process.env.LOCAL_PREVIEW_ORIGIN!).origin;
    const auth = (path: string, body: unknown) =>
      handler.POST(
        new Request(`${origin}/api/auth${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify(body),
        }),
      );
    const sent = await auth("/email-otp/send-verification-otp", {
      email,
      type: "sign-in",
    });
    if (!sent.ok) throw new Error("Code request failed");
    const admin = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!, {
      logger: false,
    });
    // Local admin key from the loopback backend's own config (not a typed API).
    (admin as unknown as { setAdminAuth(key: string): void }).setAdminAuth(
      config.adminKey,
    );
    const captured = await admin.query(
      makeFunctionReference<"query">("authDevCodes:latest"),
      { email },
    );
    if (!captured?.code) throw new Error("No captured code");
    const signedIn = await auth("/sign-in/email-otp", {
      email,
      otp: captured.code,
    });
    if (!signedIn.ok) throw new Error("Sign-in failed");
    for (const cookie of signedIn.headers.getSetCookie())
      headers.append("set-cookie", cookie);
    return Response.json({ email }, { headers });
  } catch {
    return Response.json(
      {
        error:
          "Local preview authentication is unavailable. Restart npm run dev:preview.",
      },
      { status: 503, headers },
    );
  }
}
