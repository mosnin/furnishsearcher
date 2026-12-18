import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { ConvexHttpClient } from "convex/browser";
import * as Ably from "ably";
import { api } from "@/convex/_generated/api";

/**
 * POST /api/realtime/token (ADR-005)
 * Issues an Ably token request scoped to the caller's own conversation channels:
 * `conversation:<id>` (subscribe + presence) and `conversation:<id>:typing` (subscribe + publish).
 * 503 {enabled:false} when ABLY_API_KEY is unset; clients then rely on Convex reactivity.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CHANNELS = 100;
const TTL_MS = 60 * 60 * 1000;

export async function POST() {
  const key = process.env.ABLY_API_KEY;
  if (!key) return NextResponse.json({ enabled: false }, { status: 503 });

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) return NextResponse.json({ enabled: false }, { status: 503 });

  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const token = await getToken({ template: "convex" });
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const convex = new ConvexHttpClient(convexUrl);
    convex.setAuth(token);
    const mine = await convex.query(api.messages.myConversationIds, {});
    if (!mine.userId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const capability: Record<string, ("subscribe" | "publish" | "presence")[]> = {};
    // Server-published channel (messages, booking events): clients may only listen and
    // join presence. Publishing there would let a participant inject fake "message"
    // events that look server-originated. Typing indicators go on a separate
    // `conversation:<id>:typing` channel where publish is allowed.
    for (const id of mine.conversationIds.slice(0, MAX_CHANNELS)) {
      capability[`conversation:${id}`] = ["subscribe", "presence"];
      capability[`conversation:${id}:typing`] = ["subscribe", "publish"];
    }
    const rest = new Ably.Rest({ key });
    const tokenRequest = await rest.auth.createTokenRequest({
      clientId: String(mine.userId),
      capability: Object.keys(capability).length ? capability : { "conversation:none": ["subscribe"] },
      ttl: TTL_MS,
    });
    return NextResponse.json(tokenRequest, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[realtime/token]", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not issue realtime token" }, { status: 500 });
  }
}
