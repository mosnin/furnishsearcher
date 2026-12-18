import { v } from "convex/values";
import { action, internalMutation, internalQuery, query, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { getCurrentUser, requireListingOwner, requireUser } from "./lib/auth";

/**
 * Listing video via Mux direct uploads (ADR-006). Gated on MUX_TOKEN_ID +
 * MUX_TOKEN_SECRET; webhooks (http.ts /mux/webhook) drive status changes.
 */

const MAX_VIDEOS_PER_LISTING = 3;

function muxAuth() {
  const id = process.env.MUX_TOKEN_ID;
  const secret = process.env.MUX_TOKEN_SECRET;
  if (!id || !secret) return null;
  return `Basic ${btoa(`${id}:${secret}`)}`;
}

export function muxEnabled() {
  return muxAuth() !== null;
}

const appUrl = () => (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export const createVideoUpload = action({
  args: { listingId: v.id("listings") },
  handler: async (
    ctx,
    args
  ): Promise<{ enabled: false } | { enabled: true; uploadUrl: string; videoId: Id<"listingVideos"> }> => {
    const auth = muxAuth();
    if (!auth) return { enabled: false };
    const owner: { hostId: Id<"users"> } = await ctx.runQuery(internal.media.checkUploadAllowed, { listingId: args.listingId });
    const res = await fetch("https://api.mux.com/video/v1/uploads", {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify({
        cors_origin: appUrl(),
        new_asset_settings: {
          playback_policy: ["public"],
          passthrough: args.listingId,
          video_quality: "basic",
        },
      }),
    });
    if (!res.ok) {
      console.error(`[media] Mux upload ${res.status}: ${(await res.text()).slice(0, 300)}`);
      throw new Error("Video upload is unavailable right now. Please try again later.");
    }
    const body = (await res.json()) as { data?: { id?: string; url?: string } };
    const uploadId = body.data?.id;
    const uploadUrl = body.data?.url;
    if (!uploadId || !uploadUrl) throw new Error("Video upload is unavailable right now. Please try again later.");
    const videoId: Id<"listingVideos"> = await ctx.runMutation(internal.media.recordUpload, {
      listingId: args.listingId,
      hostId: owner.hostId,
      muxUploadId: uploadId,
    });
    return { enabled: true, uploadUrl, videoId };
  },
});

export const deleteVideo = action({
  args: { videoId: v.id("listingVideos") },
  handler: async (ctx, args): Promise<null> => {
    const video: { muxAssetId?: string; muxUploadId: string; status: string } = await ctx.runQuery(
      internal.media.checkVideoOwner,
      { videoId: args.videoId }
    );
    const auth = muxAuth();
    if (auth && !video.muxAssetId && video.status === "waiting_upload") {
      // No asset yet: cancel the direct upload so a late upload cannot create an orphaned asset.
      const res = await fetch(`https://api.mux.com/video/v1/uploads/${encodeURIComponent(video.muxUploadId)}/cancel`, {
        method: "PUT",
        headers: { Authorization: auth },
      });
      if (!res.ok && res.status !== 404 && res.status !== 400) console.error(`[media] Mux upload cancel ${res.status}`);
    }
    if (auth && video.muxAssetId) {
      const res = await fetch(`https://api.mux.com/video/v1/assets/${encodeURIComponent(video.muxAssetId)}`, {
        method: "DELETE",
        headers: { Authorization: auth },
      });
      if (!res.ok && res.status !== 404) {
        console.error(`[media] Mux delete ${res.status}`);
        throw new Error("Could not delete the video right now. Please try again.");
      }
    }
    await ctx.runMutation(internal.media.removeVideo, { videoId: args.videoId });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/** Ready videos for everyone (active listings); all videos for the owner/admin. */
export const getForListing = query({
  args: { listingId: v.id("listings") },
  handler: async (ctx, args) => {
    const listing = await ctx.db.get(args.listingId);
    if (!listing) return { enabled: muxEnabled(), videos: [] };
    const user = await getCurrentUser(ctx);
    const isOwner = !!user && (user._id === listing.landlordId || user.role === "admin");
    const rows = await ctx.db
      .query("listingVideos")
      .withIndex("by_listing", (q) => q.eq("listingId", args.listingId))
      .take(20);
    const videos = rows
      .filter((r) => isOwner || (listing.status === "active" && r.status === "ready" && r.playbackId))
      .map((r) => ({
        _id: r._id,
        status: r.status,
        playbackId: r.status === "ready" ? r.playbackId : undefined,
        durationSec: r.durationSec,
        aspectRatio: r.aspectRatio,
        createdAt: r.createdAt,
        ...(isOwner ? { error: r.error } : {}),
      }));
    return { enabled: muxEnabled(), videos };
  },
});

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

export const checkUploadAllowed = internalQuery({
  args: { listingId: v.id("listings") },
  handler: async (ctx, args) => {
    const { listing } = await requireListingOwner(ctx, args.listingId);
    const existing = await ctx.db
      .query("listingVideos")
      .withIndex("by_listing", (q) => q.eq("listingId", args.listingId))
      .take(20);
    if (existing.filter((r) => r.status !== "errored").length >= MAX_VIDEOS_PER_LISTING) {
      throw new Error(`A listing can have up to ${MAX_VIDEOS_PER_LISTING} videos.`);
    }
    return { hostId: listing.landlordId };
  },
});

export const checkVideoOwner = internalQuery({
  args: { videoId: v.id("listingVideos") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const video = await ctx.db.get(args.videoId);
    if (!video) throw new Error("Video not found");
    const listing = await ctx.db.get(video.listingId);
    if (user.role !== "admin" && listing?.landlordId !== user._id && video.hostId !== user._id) {
      throw new Error("Video not found");
    }
    return { muxAssetId: video.muxAssetId, muxUploadId: video.muxUploadId, status: video.status };
  },
});

export const recordUpload = internalMutation({
  args: { listingId: v.id("listings"), hostId: v.id("users"), muxUploadId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db.insert("listingVideos", {
      listingId: args.listingId,
      hostId: args.hostId,
      muxUploadId: args.muxUploadId,
      status: "waiting_upload",
      createdAt: Date.now(),
    });
  },
});

export const removeVideo = internalMutation({
  args: { videoId: v.id("listingVideos") },
  handler: async (ctx, args) => {
    if (await ctx.db.get(args.videoId)) await ctx.db.delete(args.videoId);
    return null;
  },
});

async function findVideo(
  ctx: MutationCtx,
  ids: { assetId?: string; uploadId?: string }
) {
  if (ids.assetId) {
    const byAsset = await ctx.db
      .query("listingVideos")
      .withIndex("by_asset", (q) => q.eq("muxAssetId", ids.assetId))
      .first();
    if (byAsset) return byAsset;
  }
  if (ids.uploadId) {
    return await ctx.db
      .query("listingVideos")
      .withIndex("by_upload", (q) => q.eq("muxUploadId", ids.uploadId!))
      .first();
  }
  return null;
}

/** video.upload.asset_created */
export const applyAssetCreated = internalMutation({
  args: { uploadId: v.string(), assetId: v.string() },
  handler: async (ctx, args) => {
    const video = await findVideo(ctx, { uploadId: args.uploadId });
    if (!video) return { matched: false };
    if (video.status === "waiting_upload") {
      await ctx.db.patch(video._id, { muxAssetId: args.assetId, status: "processing" });
    } else if (!video.muxAssetId) {
      await ctx.db.patch(video._id, { muxAssetId: args.assetId });
    }
    return { matched: true };
  },
});

/** video.asset.ready */
export const applyAssetReady = internalMutation({
  args: {
    assetId: v.string(),
    uploadId: v.optional(v.string()),
    playbackId: v.optional(v.string()),
    durationSec: v.optional(v.number()),
    aspectRatio: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const video = await findVideo(ctx, { assetId: args.assetId, uploadId: args.uploadId });
    if (!video) return { matched: false };
    await ctx.db.patch(video._id, {
      muxAssetId: args.assetId,
      status: args.playbackId ? "ready" : "errored",
      playbackId: args.playbackId,
      durationSec: args.durationSec,
      aspectRatio: args.aspectRatio?.slice(0, 20),
      error: args.playbackId ? undefined : "No public playback ID",
    });
    return { matched: true };
  },
});

/** video.asset.errored / video.upload.errored / video.upload.cancelled */
export const applyErrored = internalMutation({
  args: { assetId: v.optional(v.string()), uploadId: v.optional(v.string()), error: v.string() },
  handler: async (ctx, args) => {
    const video = await findVideo(ctx, { assetId: args.assetId, uploadId: args.uploadId });
    if (!video) return { matched: false };
    await ctx.db.patch(video._id, { status: "errored", error: args.error.slice(0, 500) });
    return { matched: true };
  },
});
