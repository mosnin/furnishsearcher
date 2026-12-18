import { Rest } from "ably";
import { api } from "@/convex/_generated/api";
import { fetchAuthQuery, isAuthenticated } from "@/lib/auth-server";

/**
 * POST /api/realtime/token  `{ conversationId }`
 *
 * Issues an Ably token request for one conversation the caller takes part in:
 * subscribe (server pings) and presence (online state and typing, carried as
 * presence data). No publish capability, so a client cannot fake server events.
 *
 * - 503 when ABLY_API_KEY is not set: realtime is off and the inbox renders
 *   no presence or typing UI.
 * - 401 without a session.
 * - 403 when the caller may not see this conversation (or a block applies).
 */
const TTL_MS = 60 * 60 * 1000;
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const key = process.env.ABLY_API_KEY;
  if (!key)
    return Response.json({ enabled: false }, { status: 503, headers });
  let signedIn = false;
  try {
    signedIn = await isAuthenticated();
  } catch {
    signedIn = false;
  }
  if (!signedIn)
    return Response.json({ error: "Sign in required." }, { status: 401, headers });
  const body = (await request.json().catch(() => null)) as {
    conversationId?: unknown;
  } | null;
  const conversationId =
    typeof body?.conversationId === "string" ? body.conversationId : "";
  if (!conversationId || conversationId.length > 64)
    return Response.json({ error: "Conversation required." }, { status: 400, headers });
  try {
    const grant = await fetchAuthQuery(api.realtime.capability, {
      conversationId,
    });
    if (!grant)
      return Response.json({ error: "Not allowed." }, { status: 403, headers });
    const tokenRequest = await new Rest({ key }).auth.createTokenRequest({
      clientId: grant.clientId,
      capability: { [grant.channel]: ["subscribe", "presence"] },
      ttl: TTL_MS,
    });
    return Response.json(
      {
        tokenRequest,
        channel: grant.channel,
        clientId: grant.clientId,
        otherUserId: grant.otherUserId,
      },
      { headers },
    );
  } catch (error) {
    console.error(
      "[realtime/token]",
      error instanceof Error ? error.message : "unknown error",
    );
    return Response.json(
      { error: "Realtime is unavailable right now." },
      { status: 500, headers },
    );
  }
}
