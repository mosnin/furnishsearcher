import { v } from "convex/values";
import { action, httpAction, query } from "./_generated/server";
import { notAvailable } from "./lib/stubs";
import { userError } from "./lib/errors";

// Uploading and deleting video is for signed-in owners only. The stubs keep
// that guard so the final implementation starts from it (00-plan 1B).
async function requireSignedIn(ctx: { auth: { getUserIdentity(): Promise<unknown> } }) {
  if (!(await ctx.auth.getUserIdentity()))
    throw userError("Please sign in to continue.");
}

/**
 * Listing video through Mux direct uploads (area G). Gated on MUX_TOKEN_ID and
 * MUX_TOKEN_SECRET; /mux/webhook (MUX_WEBHOOK_SECRET) drives the status. Only
 * the listing owner or an admin may upload or delete. Phase 1B stub: video is
 * reported as not configured.
 */

/** Starts a direct upload. `enabled: false` means Mux is not configured. */
export const createVideoUpload = action({
  args: { listingId: v.id("listings") },
  returns: v.union(
    v.object({ enabled: v.literal(false) }),
    v.object({
      enabled: v.literal(true),
      uploadUrl: v.string(),
      videoId: v.id("listingVideos"),
    }),
  ),
  handler: async (ctx) => {
    await requireSignedIn(ctx);
    return { enabled: false as const };
  },
});

export const deleteVideo = action({
  args: { videoId: v.id("listingVideos") },
  returns: v.null(),
  handler: async (ctx) => {
    await requireSignedIn(ctx);
    return notAvailable();
  },
});

/** Ready videos of a published listing, for the public page. */
export const forListing = query({
  args: { listingId: v.id("listings") },
  returns: v.array(
    v.object({
      _id: v.id("listingVideos"),
      playbackId: v.string(),
      aspectRatio: v.optional(v.string()),
      durationSeconds: v.optional(v.number()),
    }),
  ),
  handler: async () => [],
});

/** POST /mux/webhook. Answers 503 until area G verifies signatures and applies events. */
export const muxWebhook = httpAction(
  async () =>
    new Response(JSON.stringify({ error: "Video is not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    }),
);
