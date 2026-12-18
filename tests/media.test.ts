import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  MAX_VIDEO_SECONDS,
  formatVideoDuration,
  listingPassthrough,
  signMuxPayload,
  verifyMuxSignature,
} from "../lib/mux";
import { seedPublishedFixtures } from "./helpers/publication";

const modules = import.meta.glob("../convex/**/*.ts");
const SECRET = "mux_webhook_test_secret";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (authUserId: string, role: "tenant" | "landlord" | "admin") =>
      ctx.db.insert("users", {
        authUserId,
        role,
        name: authUserId,
        email: `${authUserId}@example.test`,
        createdAt: 0,
      });
    const owner = await user("owner", "landlord");
    const other = await user("other-owner", "landlord");
    const tenant = await user("tenant", "tenant");
    const admin = await user("admin", "admin");
    const listing = await ctx.db.insert("listings", {
      landlordId: owner,
      title: "Sunlit loft",
      description: "Synthetic property",
      city: "Austin",
      state: "TX",
      zip: "78704",
      address: "Synthetic",
      price: 2650,
      bedrooms: 1,
      bathrooms: 1,
      propertyType: "Apartment",
      amenities: [],
      photos: [],
      petFriendly: false,
      utilitiesIncluded: true,
      parkingIncluded: false,
      availableFrom: 0,
      minStay: 1,
      status: "active",
      createdAt: 0,
      views: 0,
    });
    return { owner, other, tenant, admin, listing };
  });
  return {
    t,
    ids,
    owner: t.withIdentity({ subject: "owner" }),
    other: t.withIdentity({ subject: "other-owner" }),
    tenant: t.withIdentity({ subject: "tenant" }),
    admin: t.withIdentity({ subject: "admin" }),
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

/** Mux API stand-in: records every call and answers like Mux. */
function stubMux() {
  vi.stubEnv("MUX_TOKEN_ID", "token-id");
  vi.stubEnv("MUX_TOKEN_SECRET", "token-secret");
  vi.stubEnv("APP_URL", "https://globe.example.test/");
  const calls: { method: string; url: string; body?: unknown }[] = [];
  let upload = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({
        method,
        url,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });
      if (method === "POST" && url.endsWith("/uploads")) {
        upload += 1;
        return Response.json({
          data: {
            id: `upload-${upload}`,
            url: `https://storage.example.test/upload-${upload}`,
          },
        });
      }
      return new Response(null, { status: 204 });
    }),
  );
  return calls;
}

async function webhook(
  t: Fixture["t"],
  event: unknown,
  options: { secret?: string; header?: string | null; nowMs?: number } = {},
) {
  const body = JSON.stringify(event);
  const header =
    options.header !== undefined
      ? options.header
      : await signMuxPayload(body, options.secret ?? SECRET, options.nowMs);
  return t.fetch("/mux/webhook", {
    method: "POST",
    headers: header === null ? {} : { "mux-signature": header },
    body,
  });
}

async function uploadedVideo(f: Fixture) {
  stubMux();
  const result = await f.owner.action(api.media.createVideoUpload, {
    listingId: f.ids.listing,
  });
  if (!result.enabled) throw new Error("expected Mux to be enabled");
  return result.videoId;
}

async function readyVideo(f: Fixture, duration = 42) {
  vi.stubEnv("MUX_WEBHOOK_SECRET", SECRET);
  const videoId = await uploadedVideo(f);
  const video = (await f.t.run((ctx) => ctx.db.get(videoId)))!;
  await webhook(f.t, {
    type: "video.upload.asset_created",
    data: { id: video.muxUploadId, asset_id: "asset-1" },
  });
  const response = await webhook(f.t, {
    type: "video.asset.ready",
    data: {
      id: "asset-1",
      upload_id: video.muxUploadId,
      duration,
      aspect_ratio: "16:9",
      playback_ids: [{ id: "playback-1", policy: "public" }],
    },
  });
  expect(response.status).toBe(200);
  return videoId;
}

describe("Mux webhook signatures", () => {
  const body = '{"type":"video.asset.ready"}';
  const now = Date.UTC(2026, 11, 18, 12);

  it("accepts a signature made with the secret over t.body", async () => {
    const header = await signMuxPayload(body, SECRET, now);
    expect(await verifyMuxSignature(body, header, SECRET, now)).toBe(true);
  });

  it("refuses another secret, a changed body, or no header", async () => {
    const header = await signMuxPayload(body, SECRET, now);
    expect(await verifyMuxSignature(body, header, "other", now)).toBe(false);
    expect(await verifyMuxSignature(`${body} `, header, SECRET, now)).toBe(
      false,
    );
    expect(await verifyMuxSignature(body, null, SECRET, now)).toBe(false);
    expect(await verifyMuxSignature(body, "t=1,v1=zz", SECRET, now)).toBe(
      false,
    );
  });

  it("refuses timestamps more than five minutes old or ahead", async () => {
    const header = await signMuxPayload(body, SECRET, now);
    expect(await verifyMuxSignature(body, header, SECRET, now + 299_000)).toBe(
      true,
    );
    expect(await verifyMuxSignature(body, header, SECRET, now + 301_000)).toBe(
      false,
    );
    expect(await verifyMuxSignature(body, header, SECRET, now - 301_000)).toBe(
      false,
    );
  });

  it("accepts any matching v1 while a secret rotates", async () => {
    const good = (await signMuxPayload(body, SECRET, now)).split(",v1=")[1];
    const header = `t=${Math.floor(now / 1000)},v1=${"0".repeat(64)},v1=${good}`;
    expect(await verifyMuxSignature(body, header, SECRET, now)).toBe(true);
  });

  it("formats durations as m:ss", () => {
    expect(formatVideoDuration(65.4)).toBe("1:05");
    expect(formatVideoDuration(undefined)).toBeUndefined();
  });
});

describe("POST /mux/webhook", () => {
  it("answers 503 until the signing secret is set", async () => {
    const { t } = await fixture();
    expect((await webhook(t, { type: "video.asset.ready" })).status).toBe(503);
  });

  it("answers 401 to unsigned or wrongly signed requests and changes nothing", async () => {
    const f = await fixture();
    const videoId = await uploadedVideo(f);
    vi.stubEnv("MUX_WEBHOOK_SECRET", SECRET);
    const video = (await f.t.run((ctx) => ctx.db.get(videoId)))!;
    const event = {
      type: "video.upload.asset_created",
      data: { id: video.muxUploadId, asset_id: "asset-x" },
    };
    expect((await webhook(f.t, event, { header: null })).status).toBe(401);
    expect((await webhook(f.t, event, { secret: "forged" })).status).toBe(401);
    expect(
      (await webhook(f.t, event, { nowMs: Date.now() - 10 * 60_000 })).status,
    ).toBe(401);
    expect((await f.t.run((ctx) => ctx.db.get(videoId)))?.status).toBe(
      "waiting_upload",
    );
  });

  it("refuses oversized bodies", async () => {
    const { t } = await fixture();
    vi.stubEnv("MUX_WEBHOOK_SECRET", SECRET);
    const response = await webhook(t, { pad: "x".repeat(300 * 1024) });
    expect(response.status).toBe(413);
  });

  it("moves a video from upload to processing to ready", async () => {
    const f = await fixture();
    const videoId = await readyVideo(f);
    expect(await f.t.run((ctx) => ctx.db.get(videoId))).toMatchObject({
      status: "ready",
      muxAssetId: "asset-1",
      playbackId: "playback-1",
      durationSeconds: 42,
      aspectRatio: "16:9",
    });
    const notes = await f.t.run((ctx) =>
      ctx.db
        .query("notifications")
        .filter((q) => q.eq(q.field("userId"), f.ids.owner))
        .collect(),
    );
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      kind: "listing_video",
      title: "Your listing video is ready",
    });
  });

  it("rejects videos longer than the limit and deletes the asset", async () => {
    const f = await fixture();
    const videoId = await readyVideo(f, MAX_VIDEO_SECONDS + 30);
    const rejected = await f.t.run((ctx) => ctx.db.get(videoId));
    expect(rejected).toMatchObject({
      status: "errored",
      error: "Videos can be up to 5 minutes long.",
    });
    expect(rejected?.playbackId).toBeUndefined();
    const scheduled = await f.t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(scheduled.map((s) => s.args[0])).toContainEqual({
      assetId: "asset-1",
    });
    // A rejected video never reached visitors, so no review is requested.
    const listing = await f.t.run((ctx) => ctx.db.get(f.ids.listing));
    expect(listing?.approvalStatus).toBeUndefined();
    expect(listing?.status).toBe("active");
  });

  it("records processing failures without Mux's internal wording", async () => {
    const f = await fixture();
    vi.stubEnv("MUX_WEBHOOK_SECRET", SECRET);
    const videoId = await uploadedVideo(f);
    await webhook(f.t, {
      type: "video.upload.asset_created",
      data: {
        id: (await f.t.run((ctx) => ctx.db.get(videoId)))!.muxUploadId,
        asset_id: "asset-err",
      },
    });
    await webhook(f.t, {
      type: "video.asset.errored",
      data: { id: "asset-err", errors: { messages: ["codec internals"] } },
    });
    const video = await f.t.run((ctx) => ctx.db.get(videoId));
    expect(video?.status).toBe("errored");
    expect(video?.error).not.toContain("codec");
  });

  it("schedules deletion of an orphaned asset this app created, never others", async () => {
    const f = await fixture();
    vi.stubEnv("MUX_WEBHOOK_SECRET", SECRET);
    await webhook(f.t, {
      type: "video.asset.ready",
      data: {
        id: "asset-orphan",
        passthrough: listingPassthrough(f.ids.listing),
        playback_ids: [{ id: "p", policy: "public" }],
      },
    });
    await webhook(f.t, {
      type: "video.asset.ready",
      data: {
        id: "asset-foreign",
        passthrough: "another-app",
        playback_ids: [{ id: "q", policy: "public" }],
      },
    });
    const scheduled = await f.t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(scheduled.map((s) => s.args[0])).toEqual([
      { assetId: "asset-orphan" },
    ]);
  });
});

describe("D7: a video change needs staff review", () => {
  it("a ready video puts the listing back into review with a new revision", async () => {
    const f = await fixture();
    await seedPublishedFixtures(f.t);
    const before = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    expect(before.approvalStatus).toBe("approved");
    const videoId = await readyVideo(f);
    const after = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    expect(after).toMatchObject({
      approvalStatus: "pending",
      status: "pending",
      revision: (before.revision ?? 0) + 1,
    });
    expect(after.approvedRevision).toBeUndefined();
    // Visitors do not see the unreviewed video; the owner does.
    expect(
      await f.t.query(api.media.forListing, { listingId: f.ids.listing }),
    ).toEqual([]);
    expect(
      await f.owner.query(api.media.forListing, { listingId: f.ids.listing }),
    ).toEqual([
      {
        _id: videoId,
        playbackId: "playback-1",
        aspectRatio: "16:9",
        durationSeconds: 42,
      },
    ]);
    // Staff approve the new revision: the listing and its video go live.
    await f.admin.mutation(api.listings.approveListing, {
      id: f.ids.listing,
      expectedRevision: after.revision,
    });
    expect(
      await f.t.query(api.media.forListing, { listingId: f.ids.listing }),
    ).toHaveLength(1);
  });

  it("a redelivered ready event does not request review again", async () => {
    const f = await fixture();
    const videoId = await readyVideo(f);
    const revision = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!
      .revision;
    await f.t.mutation(internal.media.applyAssetReady, {
      assetId: "asset-1",
      playbackId: "playback-1",
      durationSeconds: 42,
    });
    expect((await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!.revision).toBe(
      revision,
    );
    expect((await f.t.run((ctx) => ctx.db.get(videoId)))?.status).toBe("ready");
  });

  it("removing a ready video also needs review; removing an unfinished upload does not", async () => {
    const f = await fixture();
    const videoId = await readyVideo(f);
    await f.t.run((ctx) =>
      ctx.db.patch(f.ids.listing, {
        approvalStatus: "approved",
        approvedRevision: 1,
        revision: 1,
        status: "active",
      }),
    );
    const calls = stubMux();
    await f.owner.action(api.media.deleteVideo, { videoId });
    expect(calls).toContainEqual({
      method: "DELETE",
      url: "https://api.mux.com/video/v1/assets/asset-1",
      body: undefined,
    });
    expect(await f.t.run((ctx) => ctx.db.get(f.ids.listing))).toMatchObject({
      approvalStatus: "pending",
      status: "pending",
      revision: 2,
    });

    const pending = await uploadedVideo(f);
    const revision = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!
      .revision;
    const cancelCalls = stubMux();
    await f.owner.action(api.media.deleteVideo, { videoId: pending });
    expect(cancelCalls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "PUT https://api.mux.com/video/v1/uploads/upload-1/cancel",
    ]);
    expect(await f.t.run((ctx) => ctx.db.get(pending))).toBeNull();
    expect((await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!.revision).toBe(
      revision,
    );
  });
});

describe("Who may upload", () => {
  it("reports Mux as not configured without its keys", async () => {
    const f = await fixture();
    expect(
      await f.owner.action(api.media.createVideoUpload, {
        listingId: f.ids.listing,
      }),
    ).toEqual({ enabled: false });
    expect(
      await f.owner.query(api.media.forEditor, { listingId: f.ids.listing }),
    ).toMatchObject({ enabled: false, videos: [] });
  });

  it("the owner gets an upload limited to the app origin and marked as ours", async () => {
    const f = await fixture();
    const calls = stubMux();
    const result = await f.owner.action(api.media.createVideoUpload, {
      listingId: f.ids.listing,
    });
    expect(result).toMatchObject({
      enabled: true,
      uploadUrl: "https://storage.example.test/upload-1",
    });
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: "https://api.mux.com/video/v1/uploads",
      body: {
        cors_origin: "https://globe.example.test",
        new_asset_settings: {
          playback_policies: ["public"],
          passthrough: listingPassthrough(f.ids.listing),
        },
      },
    });
    const editor = await f.owner.query(api.media.forEditor, {
      listingId: f.ids.listing,
    });
    expect(editor).toMatchObject({ enabled: true, maxVideos: 1 });
    expect(editor?.videos.map((v) => v.status)).toEqual(["waiting_upload"]);
  });

  it("an admin may upload for any listing", async () => {
    const f = await fixture();
    stubMux();
    const result = await f.admin.action(api.media.createVideoUpload, {
      listingId: f.ids.listing,
    });
    expect(result.enabled).toBe(true);
    const video = await f.t.run((ctx) => ctx.db.query("listingVideos").first());
    // The row belongs to the listing owner, not to the admin.
    expect(video?.ownerId).toBe(f.ids.owner);
  });

  it("other owners, travelers and visitors cannot upload, see or delete", async () => {
    const f = await fixture();
    const calls = stubMux();
    for (const caller of [f.other, f.tenant])
      await expect(
        caller.action(api.media.createVideoUpload, {
          listingId: f.ids.listing,
        }),
      ).rejects.toThrow("Listing not found");
    await expect(
      f.t.action(api.media.createVideoUpload, { listingId: f.ids.listing }),
    ).rejects.toThrow("Please sign in to continue.");
    expect(calls).toEqual([]);
    const videoId = await uploadedVideo(f);
    await expect(
      f.other.action(api.media.deleteVideo, { videoId }),
    ).rejects.toThrow("Video not found");
    expect(
      await f.other.query(api.media.forEditor, { listingId: f.ids.listing }),
    ).toBeNull();
    expect(await f.t.run((ctx) => ctx.db.get(videoId))).not.toBeNull();
  });

  it("allows one video per listing; a failed upload frees the slot", async () => {
    const f = await fixture();
    const first = await uploadedVideo(f);
    await expect(
      f.owner.action(api.media.createVideoUpload, { listingId: f.ids.listing }),
    ).rejects.toThrow("Remove the current video before uploading another.");
    await f.t.mutation(internal.media.applyErrored, {
      uploadId: "upload-1",
      error: "The upload did not finish. Try again.",
    });
    expect((await f.t.run((ctx) => ctx.db.get(first)))?.status).toBe("errored");
    const again = await f.owner.action(api.media.createVideoUpload, {
      listingId: f.ids.listing,
    });
    expect(again.enabled).toBe(true);
  });

  it("limits uploads per account per hour", async () => {
    const f = await fixture();
    stubMux();
    for (let i = 0; i < 10; i++) {
      const result = await f.owner.action(api.media.createVideoUpload, {
        listingId: f.ids.listing,
      });
      if (!result.enabled) throw new Error("expected an upload");
      await f.t.run((ctx) =>
        ctx.db.patch(result.videoId, { status: "errored" }),
      );
    }
    await expect(
      f.owner.action(api.media.createVideoUpload, { listingId: f.ids.listing }),
    ).rejects.toThrow("Too many video uploads. Try again in an hour.");
  });

  it("a new upload clears earlier failed uploads and their Mux leftovers", async () => {
    const f = await fixture();
    stubMux();
    // 25 failed uploads: more than one page of rows, newest last.
    await f.t.run(async (ctx) => {
      for (let i = 0; i < 25; i++)
        await ctx.db.insert("listingVideos", {
          listingId: f.ids.listing,
          ownerId: f.ids.owner,
          muxUploadId: `old-upload-${i}`,
          muxAssetId: i === 24 ? "errored-asset" : undefined,
          status: "errored",
          error: "The upload did not finish. Try again.",
          createdAt: i,
          updatedAt: i,
        });
    });
    const result = await f.owner.action(api.media.createVideoUpload, {
      listingId: f.ids.listing,
    });
    if (!result.enabled) throw new Error("expected an upload");
    const editor = await f.owner.query(api.media.forEditor, {
      listingId: f.ids.listing,
    });
    expect(editor?.videos[0]?._id).toBe(result.videoId);
    // Only the 20 newest failures are read per upload; the next one clears the rest.
    const left = await f.t.run((ctx) => ctx.db.query("listingVideos").collect());
    expect(left.map((v) => v._id)).toContain(result.videoId);
    expect(left.length).toBeLessThanOrEqual(6);
    const scheduled = await f.t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(scheduled.map((s) => s.args[0])).toContainEqual({
      assetId: "errored-asset",
    });
  });

  it("reads the newest videos first, so a ready video is never hidden by old rows", async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let i = 0; i < 25; i++)
        await ctx.db.insert("listingVideos", {
          listingId: f.ids.listing,
          ownerId: f.ids.owner,
          muxUploadId: `old-upload-${i}`,
          status: "errored",
          createdAt: i,
          updatedAt: i,
        });
      await ctx.db.insert("listingVideos", {
        listingId: f.ids.listing,
        ownerId: f.ids.owner,
        muxUploadId: "current",
        muxAssetId: "asset-current",
        playbackId: "playback-current",
        status: "ready",
        createdAt: 100,
        updatedAt: 100,
      });
    });
    const videos = await f.owner.query(api.media.forListing, {
      listingId: f.ids.listing,
    });
    expect(videos.map((v) => v.playbackId)).toEqual(["playback-current"]);
    stubMux();
    await expect(
      f.owner.action(api.media.createVideoUpload, { listingId: f.ids.listing }),
    ).rejects.toThrow("Remove the current video before uploading another.");
  });

  it("purging removes every row, beyond one batch", async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      for (let i = 0; i < 45; i++)
        await ctx.db.insert("listingVideos", {
          listingId: f.ids.listing,
          ownerId: f.ids.owner,
          muxUploadId: `upload-${i}`,
          status: "errored",
          createdAt: i,
          updatedAt: i,
        });
    });
    await f.t.mutation(internal.media.purgeListing, {
      listingId: f.ids.listing as Id<"listings">,
    });
    expect(
      await f.t.run((ctx) => ctx.db.query("listingVideos").collect()),
    ).toEqual([]);
  });

  it("purging a deleted listing removes rows and schedules Mux cleanup", async () => {
    const f = await fixture();
    await readyVideo(f);
    await f.t.mutation(internal.media.purgeListing, {
      listingId: f.ids.listing as Id<"listings">,
    });
    expect(
      await f.t.run((ctx) => ctx.db.query("listingVideos").collect()),
    ).toEqual([]);
    const scheduled = await f.t.run((ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(scheduled.map((s) => s.args[0])).toContainEqual({
      assetId: "asset-1",
    });
  });
});

describe("Mux webhook: asset deleted and body size", () => {
  it("an asset deleted at Mux fails the video and, when it was ready, needs review again (D7)", async () => {
    const f = await fixture();
    await seedPublishedFixtures(f.t);
    const videoId = await readyVideo(f);
    // Staff approve the video, then the asset disappears at Mux.
    const pending = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    await f.admin.mutation(api.listings.approveListing, {
      id: f.ids.listing,
      expectedRevision: pending.revision,
    });
    const response = await webhook(f.t, {
      type: "video.asset.deleted",
      data: { id: "asset-1" },
    });
    expect(response.status).toBe(200);
    const video = await f.t.run((ctx) => ctx.db.get(videoId));
    expect(video).toMatchObject({ status: "errored" });
    expect(video?.playbackId).toBeUndefined();
    expect(video?.error).toContain("removed");
    const listing = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    expect(listing).toMatchObject({
      approvalStatus: "pending",
      status: "pending",
      revision: (pending.revision ?? 0) + 1,
    });
    expect(
      await f.owner.query(api.media.forListing, { listingId: f.ids.listing }),
    ).toEqual([]);
    // A failed video frees the slot for a new upload.
    const again = await f.owner.action(api.media.createVideoUpload, {
      listingId: f.ids.listing,
    });
    expect(again.enabled).toBe(true);
  });

  it("a deleted event for a video that already failed keeps its reason and asks no review", async () => {
    const f = await fixture();
    const videoId = await readyVideo(f, MAX_VIDEO_SECONDS + 30);
    const revision = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!.revision;
    // The app deleted the rejected asset itself; Mux reports the deletion.
    await webhook(f.t, { type: "video.asset.deleted", data: { id: "asset-1" } });
    expect(await f.t.run((ctx) => ctx.db.get(videoId))).toMatchObject({
      status: "errored",
      error: "Videos can be up to 5 minutes long.",
    });
    expect((await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!.revision).toBe(revision);
  });

  it("a deleted event for an unknown asset changes nothing", async () => {
    const f = await fixture();
    vi.stubEnv("MUX_WEBHOOK_SECRET", SECRET);
    const result = await f.t.mutation(internal.media.applyDeleted, {
      assetId: "asset-unknown",
    });
    expect(result).toEqual({ matched: false });
  });

  it("measures the body limit in UTF-8 bytes, not UTF-16 units", async () => {
    const { t } = await fixture();
    vi.stubEnv("MUX_WEBHOOK_SECRET", SECRET);
    // 100k three-byte characters: about 300 KiB on the wire, 100k string units.
    const wide = await webhook(t, { type: "noop", data: { pad: "€".repeat(100_000) } });
    expect(wide.status).toBe(413);
    const narrow = await webhook(t, { type: "noop", data: { pad: "€".repeat(1_000) } });
    expect(narrow.status).toBe(200);
  });
});
