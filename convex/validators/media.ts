import { v } from "convex/values";

// Owned by area G (00-plan section 5). Mux direct uploads; webhooks on
// /mux/webhook drive the status.

export const videoStatus = v.union(
  v.literal("waiting_upload"),
  v.literal("processing"),
  v.literal("ready"),
  v.literal("errored"),
);

export const listingVideoFields = {
  listingId: v.id("listings"),
  ownerId: v.id("users"),
  muxUploadId: v.string(),
  muxAssetId: v.optional(v.string()),
  playbackId: v.optional(v.string()),
  status: videoStatus,
  durationSeconds: v.optional(v.number()),
  aspectRatio: v.optional(v.string()),
  error: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
};
