import { v } from "convex/values";
import {
  action,
  httpAction,
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { findActiveUser, requireUser } from "./lib/auth";
import { userError } from "./lib/errors";
import { notify } from "./lib/notify";
import { rateLimit } from "./lib/rateLimit";
import { publiclyVisible } from "./lib/publication";
import { syncGeo } from "./lib/geo";
import { videoStatus } from "./validators/media";
import {
  MAX_VIDEO_SECONDS,
  MUX_PASSTHROUGH_PREFIX,
  MUX_WEBHOOK_MAX_BYTES,
  listingPassthrough,
  verifyMuxSignature,
} from "../lib/mux";

/**
 * Listing video through Mux direct uploads (area G, 03 section 2.10).
 *
 * - Enabled only when MUX_TOKEN_ID and MUX_TOKEN_SECRET are set on the Convex
 *   deployment. The browser uploads straight to Mux; it never sends the file
 *   through Convex. The upload URL is limited to the app origin (APP_URL).
 * - POST /mux/webhook (signed with MUX_WEBHOOK_SECRET) moves a video through
 *   waiting_upload -> processing -> ready or errored; an asset deleted at Mux
 *   (video.asset.deleted) also ends errored.
 * - Only the listing owner or an admin may upload, see unpublished videos or
 *   delete (`listing.landlordId === user._id || admin`).
 * - Decision D7: a video becoming ready, or a ready video being removed, is a
 *   content change. The listing gets a new revision and waits for staff review,
 *   exactly like a content edit in `listings.update`.
 * - One video per listing. Remove it to upload another.
 */

export const MAX_VIDEOS_PER_LISTING = 1;
const UPLOADS_PER_HOUR = 10;
const MUX_API = "https://api.mux.com/video/v1";

const UNAVAILABLE =
  "Video upload is unavailable right now. Please try again later.";

function muxConfig() {
  const id = process.env.MUX_TOKEN_ID;
  const secret = process.env.MUX_TOKEN_SECRET;
  if (!id || !secret) return null;
  return {
    authorization: `Basic ${btoa(`${id}:${secret}`)}`,
    origin: (
      process.env.APP_URL ??
      process.env.SITE_URL ??
      process.env.NEXT_PUBLIC_APP_URL ??
      ""
    ).replace(/\/$/, ""),
  };
}

export const muxEnabled = () => muxConfig() !== null;

type Ctx = QueryCtx | MutationCtx;

/** The signed-in caller when they own the listing or are an admin, else null. */
async function managerOf(ctx: Ctx, listing: Doc<"listings">) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await findActiveUser(ctx, identity.subject);
  if (!user) return null;
  return user.role === "admin" || listing.landlordId === user._id ? user : null;
}

/** Same check, throwing. "Listing not found" also covers "not yours". */
async function requireManager(ctx: Ctx, listingId: Id<"listings">) {
  await requireUser(ctx);
  const listing = await ctx.db.get(listingId);
  const user = listing && (await managerOf(ctx, listing));
  if (!listing || !user) throw userError("Listing not found");
  return { listing, user };
}

/**
 * A listing's videos, newest first. Bounded: a listing holds one live video,
 * and failed uploads are cleared when the next upload starts, so the newest 20
 * always include every row that matters.
 */
async function videosOf(ctx: Ctx, listingId: Id<"listings">) {
  return ctx.db
    .query("listingVideos")
    .withIndex("by_listing", (q) => q.eq("listingId", listingId))
    .order("desc")
    .take(20);
}

/** Deletes a row and schedules removal of whatever Mux still holds for it. */
async function dropVideoRow(ctx: MutationCtx, video: Doc<"listingVideos">) {
  await ctx.db.delete(video._id);
  await ctx.scheduler.runAfter(0, internal.media.deleteMuxMedia, {
    assetId: video.muxAssetId,
    uploadId: video.muxAssetId ? undefined : video.muxUploadId,
  });
}

/** Videos that hold a slot: everything except failed uploads. */
const holdsSlot = (video: Doc<"listingVideos">) => video.status !== "errored";

/**
 * D7: a visible video changed. Same fields as a content edit in
 * `listings.update`: new revision, approval pending, listing pending.
 */
async function requireReapproval(ctx: MutationCtx, listingId: Id<"listings">) {
  const listing = await ctx.db.get(listingId);
  if (!listing) return;
  const next = {
    revision: (listing.revision ?? 0) + 1,
    approvalStatus: "pending" as const,
    approvedRevision: undefined,
    status: "pending" as const,
  };
  await ctx.db.patch(listing._id, next);
  if (listing.status !== next.status)
    await syncGeo(ctx, { ...listing, ...next });
}

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------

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
  handler: async (
    ctx,
    args,
  ): Promise<
    | { enabled: false }
    | { enabled: true; uploadUrl: string; videoId: Id<"listingVideos"> }
  > => {
    if (!(await ctx.auth.getUserIdentity()))
      throw userError("Please sign in to continue.");
    const config = muxConfig();
    if (!config) return { enabled: false };
    if (!config.origin) {
      console.error(
        "[media] APP_URL is not set; Mux uploads need a CORS origin.",
      );
      throw userError(UNAVAILABLE);
    }
    const { ownerId } = await ctx.runMutation(internal.media.reserveUpload, {
      listingId: args.listingId,
    });
    const response = await fetch(`${MUX_API}/uploads`, {
      method: "POST",
      headers: {
        Authorization: config.authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cors_origin: config.origin,
        timeout: 3600,
        new_asset_settings: {
          playback_policies: ["public"],
          passthrough: listingPassthrough(args.listingId),
          video_quality: "basic",
          max_resolution_tier: "1080p",
        },
      }),
    });
    if (!response.ok) {
      console.error(
        `[media] Mux upload ${response.status}: ${(await response.text()).slice(0, 300)}`,
      );
      throw userError(UNAVAILABLE);
    }
    const body = (await response.json()) as {
      data?: { id?: string; url?: string };
    };
    const uploadId = body.data?.id;
    const uploadUrl = body.data?.url;
    if (!uploadId || !uploadUrl?.startsWith("https://"))
      throw userError(UNAVAILABLE);
    try {
      const videoId: Id<"listingVideos"> = await ctx.runMutation(
        internal.media.recordUpload,
        { listingId: args.listingId, ownerId, muxUploadId: uploadId },
      );
      return { enabled: true, uploadUrl, videoId };
    } catch (error) {
      // Another upload took the slot between the check and now.
      await cancelUpload(config.authorization, uploadId);
      throw error;
    }
  },
});

/** Removes a video (any status). The owner or an admin only. */
export const deleteVideo = action({
  args: { videoId: v.id("listingVideos") },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    if (!(await ctx.auth.getUserIdentity()))
      throw userError("Please sign in to continue.");
    const video: {
      muxAssetId?: string;
      muxUploadId: string;
      status: Doc<"listingVideos">["status"];
    } = await ctx.runQuery(internal.media.videoForManager, {
      videoId: args.videoId,
    });
    const config = muxConfig();
    if (config && !video.muxAssetId && video.status === "waiting_upload")
      // No asset yet: cancel the upload so a late upload cannot create one.
      await cancelUpload(config.authorization, video.muxUploadId);
    if (config && video.muxAssetId) {
      const response = await fetch(
        `${MUX_API}/assets/${encodeURIComponent(video.muxAssetId)}`,
        { method: "DELETE", headers: { Authorization: config.authorization } },
      );
      if (!response.ok && response.status !== 404) {
        console.error(`[media] Mux delete ${response.status}`);
        throw userError(
          "Could not remove the video right now. Please try again.",
        );
      }
    }
    await ctx.runMutation(internal.media.removeVideo, {
      videoId: args.videoId,
    });
    return null;
  },
});

/**
 * Ready videos for the public listing page. Visitors see them only while the
 * listing is publicly visible; the owner and admins always see ready videos.
 */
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
  handler: async (ctx, args) => {
    const listing = await ctx.db.get(args.listingId);
    if (!listing) return [];
    if (
      !(await managerOf(ctx, listing)) &&
      !(await publiclyVisible(ctx, listing))
    )
      return [];
    return (await videosOf(ctx, args.listingId)).flatMap((video) =>
      video.status === "ready" && video.playbackId
        ? [
            {
              _id: video._id,
              playbackId: video.playbackId,
              aspectRatio: video.aspectRatio,
              durationSeconds: video.durationSeconds,
            },
          ]
        : [],
    );
  },
});

/** The listing editor's view: every video with its status. Null when not yours. */
export const forEditor = query({
  args: { listingId: v.id("listings") },
  returns: v.union(
    v.null(),
    v.object({
      enabled: v.boolean(),
      maxVideos: v.number(),
      videos: v.array(
        v.object({
          _id: v.id("listingVideos"),
          status: videoStatus,
          playbackId: v.optional(v.string()),
          aspectRatio: v.optional(v.string()),
          durationSeconds: v.optional(v.number()),
          error: v.optional(v.string()),
          createdAt: v.number(),
        }),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    const listing = await ctx.db.get(args.listingId);
    if (!listing || !(await managerOf(ctx, listing))) return null;
    const videos = await videosOf(ctx, args.listingId);
    return {
      enabled: muxEnabled(),
      maxVideos: MAX_VIDEOS_PER_LISTING,
      videos: videos
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((video) => ({
          _id: video._id,
          status: video.status,
          playbackId: video.status === "ready" ? video.playbackId : undefined,
          aspectRatio: video.aspectRatio,
          durationSeconds: video.durationSeconds,
          error: video.error,
          createdAt: video.createdAt,
        })),
    };
  },
});

// ---------------------------------------------------------------------------
// Internal functions
// ---------------------------------------------------------------------------

/** Owner check, slot check and per-account rate limit before Mux is called. */
export const reserveUpload = internalMutation({
  args: { listingId: v.id("listings") },
  returns: v.object({ ownerId: v.id("users") }),
  handler: async (ctx, args) => {
    const { listing, user } = await requireManager(ctx, args.listingId);
    const used = (await videosOf(ctx, listing._id)).filter(holdsSlot).length;
    if (used >= MAX_VIDEOS_PER_LISTING)
      throw userError("Remove the current video before uploading another.");
    await rateLimit(ctx, `video-upload:${user._id}`, {
      max: UPLOADS_PER_HOUR,
      windowMs: 60 * 60 * 1000,
      message: "Too many video uploads. Try again in an hour.",
    });
    return { ownerId: listing.landlordId };
  },
});

export const recordUpload = internalMutation({
  args: {
    listingId: v.id("listings"),
    ownerId: v.id("users"),
    muxUploadId: v.string(),
  },
  returns: v.id("listingVideos"),
  handler: async (ctx, args) => {
    const videos = await videosOf(ctx, args.listingId);
    if (videos.filter(holdsSlot).length >= MAX_VIDEOS_PER_LISTING)
      throw userError("Remove the current video before uploading another.");
    // Failed uploads are replaced by this one: clear them (and any errored
    // asset Mux still keeps) so rows never pile up on a listing.
    for (const video of videos)
      if (!holdsSlot(video)) await dropVideoRow(ctx, video);
    const now = Date.now();
    return ctx.db.insert("listingVideos", {
      listingId: args.listingId,
      ownerId: args.ownerId,
      muxUploadId: args.muxUploadId,
      status: "waiting_upload",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const videoForManager = internalQuery({
  args: { videoId: v.id("listingVideos") },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const video = await ctx.db.get(args.videoId);
    const listing = video && (await ctx.db.get(video.listingId));
    if (!video || !listing || !(await managerOf(ctx, listing)))
      throw userError("Video not found");
    return {
      muxAssetId: video.muxAssetId,
      muxUploadId: video.muxUploadId,
      status: video.status,
    };
  },
});

export const removeVideo = internalMutation({
  args: { videoId: v.id("listingVideos") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const video = await ctx.db.get(args.videoId);
    if (!video) return null;
    await ctx.db.delete(video._id);
    if (video.status === "ready") await requireReapproval(ctx, video.listingId);
    return null;
  },
});

/**
 * For listing deletion (area A's `listings.deleteListing`): removes the rows and
 * deletes the Mux assets. Not a content change, so no review is requested.
 */
export const purgeListing = internalMutation({
  args: { listingId: v.id("listings") },
  returns: v.null(),
  handler: async (ctx, args) => {
    // Batches until none are left; deletes are visible to the next read.
    for (;;) {
      const batch = await videosOf(ctx, args.listingId);
      if (!batch.length) return null;
      for (const video of batch) await dropVideoRow(ctx, video);
    }
  },
});

async function cancelUpload(authorization: string, uploadId: string) {
  const response = await fetch(
    `${MUX_API}/uploads/${encodeURIComponent(uploadId)}/cancel`,
    { method: "PUT", headers: { Authorization: authorization } },
  );
  // 400: already finished or cancelled; 404: gone. Neither needs a retry.
  if (!response.ok && response.status !== 400 && response.status !== 404)
    console.error(`[media] Mux upload cancel ${response.status}`);
}

/** Best-effort cleanup of an asset or upload this app no longer tracks. */
export const deleteMuxMedia = internalAction({
  args: { assetId: v.optional(v.string()), uploadId: v.optional(v.string()) },
  returns: v.null(),
  handler: async (_ctx, args) => {
    const config = muxConfig();
    if (!config) return null;
    if (args.assetId) {
      const response = await fetch(
        `${MUX_API}/assets/${encodeURIComponent(args.assetId)}`,
        { method: "DELETE", headers: { Authorization: config.authorization } },
      );
      if (!response.ok && response.status !== 404)
        console.error(`[media] Mux orphan delete ${response.status}`);
    } else if (args.uploadId)
      await cancelUpload(config.authorization, args.uploadId);
    return null;
  },
});

async function findVideo(
  ctx: MutationCtx,
  ids: { assetId?: string; uploadId?: string },
) {
  if (ids.assetId) {
    const byAsset = await ctx.db
      .query("listingVideos")
      .withIndex("by_asset", (q) => q.eq("muxAssetId", ids.assetId))
      .first();
    if (byAsset) return byAsset;
  }
  if (ids.uploadId)
    return ctx.db
      .query("listingVideos")
      .withIndex("by_upload", (q) => q.eq("muxUploadId", ids.uploadId!))
      .first();
  return null;
}

/** An event for an asset this app made but no longer tracks (deleted mid-upload). */
async function dropOrphan(
  ctx: MutationCtx,
  assetId: string | undefined,
  passthrough: string | undefined,
) {
  if (assetId && passthrough?.startsWith(MUX_PASSTHROUGH_PREFIX))
    await ctx.scheduler.runAfter(0, internal.media.deleteMuxMedia, { assetId });
  return { matched: false };
}

const matched = v.object({ matched: v.boolean() });

/** Stored when Mux reports the asset deleted outside this app. */
const ASSET_DELETED = "This video was removed from the video service. Upload it again.";

/** video.upload.asset_created */
export const applyAssetCreated = internalMutation({
  args: {
    uploadId: v.string(),
    assetId: v.string(),
    passthrough: v.optional(v.string()),
  },
  returns: matched,
  handler: async (ctx, args) => {
    const video = await findVideo(ctx, { uploadId: args.uploadId });
    if (!video) return dropOrphan(ctx, args.assetId, args.passthrough);
    if (video.status === "waiting_upload")
      await ctx.db.patch(video._id, {
        muxAssetId: args.assetId,
        status: "processing",
        updatedAt: Date.now(),
      });
    else if (!video.muxAssetId)
      await ctx.db.patch(video._id, {
        muxAssetId: args.assetId,
        updatedAt: Date.now(),
      });
    return { matched: true };
  },
});

/** video.asset.ready */
export const applyAssetReady = internalMutation({
  args: {
    assetId: v.string(),
    uploadId: v.optional(v.string()),
    playbackId: v.optional(v.string()),
    durationSeconds: v.optional(v.number()),
    aspectRatio: v.optional(v.string()),
    passthrough: v.optional(v.string()),
  },
  returns: matched,
  handler: async (ctx, args) => {
    const video = await findVideo(ctx, {
      assetId: args.assetId,
      uploadId: args.uploadId,
    });
    if (!video) return dropOrphan(ctx, args.assetId, args.passthrough);
    // Redelivery of an event already applied: nothing changes, no new review.
    if (video.status === "ready" && video.playbackId === args.playbackId)
      return { matched: true };
    const tooLong =
      args.durationSeconds !== undefined &&
      args.durationSeconds > MAX_VIDEO_SECONDS + 1;
    const error = !args.playbackId
      ? "The video has no public playback."
      : tooLong
        ? `Videos can be up to ${MAX_VIDEO_SECONDS / 60} minutes long.`
        : undefined;
    await ctx.db.patch(video._id, {
      muxAssetId: args.assetId,
      status: error ? "errored" : "ready",
      playbackId: error ? undefined : args.playbackId,
      durationSeconds: args.durationSeconds,
      aspectRatio: args.aspectRatio?.slice(0, 20),
      error,
      updatedAt: Date.now(),
    });
    const listing = await ctx.db.get(video.listingId);
    const href = `/dashboard/landlord/listings/${video.listingId}/edit`;
    if (error) {
      // Rejected videos are not kept at Mux.
      await ctx.scheduler.runAfter(0, internal.media.deleteMuxMedia, {
        assetId: args.assetId,
      });
      await notify(ctx, {
        userId: video.ownerId,
        kind: "listing_video",
        title: "Your listing video could not be used",
        body: listing ? `${listing.title}: ${error}` : error,
        href,
        groupKey: `video:${video._id}`,
      });
      return { matched: true };
    }
    await requireReapproval(ctx, video.listingId);
    await notify(ctx, {
      userId: video.ownerId,
      kind: "listing_video",
      title: "Your listing video is ready",
      body: listing
        ? `It appears on ${listing.title} after staff review.`
        : "It appears on the listing after staff review.",
      href,
      groupKey: `video:${video._id}`,
    });
    return { matched: true };
  },
});

/** video.asset.errored, video.upload.errored, video.upload.cancelled */
export const applyErrored = internalMutation({
  args: {
    assetId: v.optional(v.string()),
    uploadId: v.optional(v.string()),
    error: v.string(),
  },
  returns: matched,
  handler: async (ctx, args) => {
    const video = await findVideo(ctx, {
      assetId: args.assetId,
      uploadId: args.uploadId,
    });
    if (!video) return { matched: false };
    const wasReady = video.status === "ready";
    await ctx.db.patch(video._id, {
      status: "errored",
      playbackId: undefined,
      error: args.error.slice(0, 300),
      updatedAt: Date.now(),
    });
    if (wasReady) await requireReapproval(ctx, video.listingId);
    return { matched: true };
  },
});

/**
 * video.asset.deleted: the asset is gone at Mux (deleted from the Mux
 * dashboard or API, not through this app, which removes its row first).
 * The row stays as a failed upload so the owner sees why and can upload
 * again; a ready video disappearing is a visible change (D7), exactly as in
 * applyErrored. An already failed row keeps its original reason.
 */
export const applyDeleted = internalMutation({
  args: { assetId: v.string() },
  returns: matched,
  handler: async (ctx, args) => {
    const video = await findVideo(ctx, { assetId: args.assetId });
    if (!video) return { matched: false };
    if (video.status === "errored") return { matched: true };
    const wasReady = video.status === "ready";
    await ctx.db.patch(video._id, {
      status: "errored",
      playbackId: undefined,
      error: ASSET_DELETED,
      updatedAt: Date.now(),
    });
    if (wasReady) await requireReapproval(ctx, video.listingId);
    return { matched: true };
  },
});

// ---------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------

type MuxEvent = {
  type?: string;
  data?: {
    id?: string;
    asset_id?: string;
    upload_id?: string;
    passthrough?: string;
    new_asset_settings?: { passthrough?: string };
    playback_ids?: { id?: string; policy?: string }[];
    duration?: number;
    aspect_ratio?: string;
    errors?: { type?: string; messages?: string[] };
    error?: { type?: string; message?: string };
  };
};

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

/** Text we store for a failed video. Mux's own wording stays in the logs. */
const PROCESSING_FAILED =
  "Mux could not process this file. Try another video file.";

/** POST /mux/webhook. Signature first, then a small set of event types. */
export const muxWebhook = httpAction(async (ctx, request) => {
  const secret = process.env.MUX_WEBHOOK_SECRET;
  if (!secret) return json(503, { error: "Video is not configured" });
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MUX_WEBHOOK_MAX_BYTES)
    return json(413, { error: "Payload too large" });
  // The limit is in bytes: a string length counts UTF-16 units, which
  // undercounts any non-ASCII body.
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MUX_WEBHOOK_MAX_BYTES)
    return json(413, { error: "Payload too large" });
  const rawBody = new TextDecoder().decode(bytes);
  if (
    !(await verifyMuxSignature(
      rawBody,
      request.headers.get("mux-signature"),
      secret,
    ))
  )
    return json(401, { error: "Invalid signature" });
  let event: MuxEvent;
  try {
    event = JSON.parse(rawBody) as MuxEvent;
  } catch {
    return json(400, { error: "Invalid JSON" });
  }
  const data = event.data ?? {};
  switch (event.type) {
    case "video.upload.asset_created":
      if (data.id && data.asset_id)
        await ctx.runMutation(internal.media.applyAssetCreated, {
          uploadId: data.id,
          assetId: data.asset_id,
          passthrough: data.new_asset_settings?.passthrough,
        });
      break;
    case "video.asset.ready": {
      if (!data.id) break;
      const playback =
        data.playback_ids?.find((p) => p.policy === "public") ?? undefined;
      await ctx.runMutation(internal.media.applyAssetReady, {
        assetId: data.id,
        uploadId: data.upload_id,
        playbackId: playback?.id,
        durationSeconds:
          typeof data.duration === "number" && Number.isFinite(data.duration)
            ? data.duration
            : undefined,
        aspectRatio:
          typeof data.aspect_ratio === "string" ? data.aspect_ratio : undefined,
        passthrough: data.passthrough,
      });
      break;
    }
    case "video.asset.errored":
      if (data.id) {
        console.error(
          `[media] Mux asset errored: ${(data.errors?.messages ?? []).join("; ").slice(0, 300)}`,
        );
        await ctx.runMutation(internal.media.applyErrored, {
          assetId: data.id,
          uploadId: data.upload_id,
          error: PROCESSING_FAILED,
        });
      }
      break;
    case "video.asset.deleted":
      if (data.id)
        await ctx.runMutation(internal.media.applyDeleted, { assetId: data.id });
      break;
    case "video.upload.errored":
    case "video.upload.cancelled":
      if (data.id)
        await ctx.runMutation(internal.media.applyErrored, {
          uploadId: data.id,
          error:
            event.type === "video.upload.cancelled"
              ? "The upload was cancelled."
              : "The upload did not finish. Try again.",
        });
      break;
    default:
      break;
  }
  return json(200, { received: true });
});
