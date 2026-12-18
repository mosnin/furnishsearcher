import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { audit, isAdmin, requireUser } from "./lib/auth";
import { rateLimit } from "./lib/rateLimit";

/** Signed-in users only; 60 uploads per hour per user. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await rateLimit(ctx, `upload:${user._id}`, 60, 60 * 60 * 1000);
    return await ctx.storage.generateUploadUrl();
  },
});

/** Serving URL for an uploaded file (storage URLs are public by design). */
export const getUrl = query({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => await ctx.storage.getUrl(storageId),
});

/**
 * Remove an uploaded file from the caller's profile and listings.
 *
 * Uploads are not attributed to an uploader in the schema, and storage URLs
 * are public, so a reference on the caller's own documents does NOT prove the
 * caller uploaded the blob: anyone can paste another user's photo URL into
 * their profile or listing. Non-admins therefore only detach the file from
 * their own documents; the blob itself is deleted only by an admin (audited).
 * Returns `deleted` (blob removed) and `detached` (references removed).
 */
export const deleteFile = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const user = await requireUser(ctx);
    const url = await ctx.storage.getUrl(storageId);
    if (!url) return { deleted: false, detached: false };

    if (isAdmin(user)) {
      await ctx.storage.delete(storageId);
      await audit(ctx, user._id, "file.delete", { table: "_storage", id: storageId });
      return { deleted: true, detached: false };
    }

    let detached = false;
    const userPatch: { profilePhoto?: undefined; petPhoto?: undefined } = {};
    if (user.profilePhoto === url) {
      userPatch.profilePhoto = undefined;
      detached = true;
    }
    if (user.petPhoto === url) {
      userPatch.petPhoto = undefined;
      detached = true;
    }
    if (detached) await ctx.db.patch(user._id, userPatch);

    const listings = await ctx.db
      .query("listings")
      .withIndex("by_landlord", (q) => q.eq("landlordId", user._id))
      .take(200);
    for (const l of listings) {
      if (!l.photos.includes(url)) continue;
      const photos = l.photos.filter((p) => p !== url);
      // Never leave a listing with zero photos (create/update require at least one).
      if (photos.length === 0) throw new Error("A listing needs at least one photo. Add another photo first.");
      await ctx.db.patch(l._id, { photos, updatedAt: Date.now() });
      detached = true;
    }
    if (!detached) throw new Error("This file is not attached to your profile or listings");
    return { deleted: false, detached: true };
  },
});
