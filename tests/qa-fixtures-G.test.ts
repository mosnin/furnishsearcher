import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import {
  QA_NOW,
  qaPeople,
  recordResults,
  seedQaWorld,
  shapeOf,
  type QaCallSpec,
  type QaWorld,
} from "./helpers/qa-world";

/**
 * Area G QA fixtures (docs/qa-fixtures.md): host listing management screens.
 * Same contract as tests/qa-fixtures.test.ts: the committed JSON must keep the
 * shape the live functions return. `QA_RECORD=1 npx vitest run
 * tests/qa-fixtures-G.test.ts` rewrites the files.
 *
 * The world gets one extra row: a ready Mux video on the first rental, so the
 * edit screen shows the video tour editor with a video. Mux keys are stubbed so
 * `media.forEditor` reports video as available.
 */
const modules = import.meta.glob("../convex/**/*.ts");
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));
const root = join(__dirname, "fixtures", "qa");
const recording = process.env.QA_RECORD === "1";
const page = (numItems: number) => ({ paginationOpts: { cursor: null, numItems } });
const call = (ref: QaCallSpec["ref"], args: Record<string, unknown> = {}) => ({
  ref,
  args,
});

type Entry = {
  file: string;
  calls: (world: QaWorld) => QaCallSpec[];
  extra?: (world: QaWorld) => Record<string, unknown>;
};

const entries: Entry[] = [
  {
    file: "G/listing-edit.json",
    calls: ({ ids }) => [
      call(api.listings.getById, { id: ids.listings[0] }),
      call(api.media.forEditor, { listingId: ids.listings[0] }),
      call(api.bookings.stayPolicy, { listingId: ids.listings[0] }),
    ],
    extra: ({ ids }) => ({ listingId: ids.listings[0] }),
  },
  {
    file: "G/listing-edit-no-video.json",
    calls: ({ ids }) => [
      call(api.listings.getById, { id: ids.listings[1] }),
      call(api.media.forEditor, { listingId: ids.listings[1] }),
      call(api.bookings.stayPolicy, { listingId: ids.listings[1] }),
    ],
    extra: ({ ids }) => ({ listingId: ids.listings[1] }),
  },
  {
    file: "G/listing-edit-video-waiting.json",
    calls: ({ ids }) => [
      call(api.listings.getById, { id: ids.listings[2] }),
      call(api.media.forEditor, { listingId: ids.listings[2] }),
      call(api.bookings.stayPolicy, { listingId: ids.listings[2] }),
    ],
    extra: ({ ids }) => ({ listingId: ids.listings[2] }),
  },
  {
    file: "G/landlord-analytics.json",
    calls: () => [
      call(api.listingPerformance.properties, page(30)),
      call(api.listingPerformance.report, { days: 90, refreshKey: "qa" }),
      call(api.mapEligibility.report, { days: 90, refreshKey: "qa" }),
    ],
  },
  {
    file: "G/landlord-billing.json",
    calls: ({ ids }) => [
      call(api.payments.getSubscription, { userId: ids.landlord }),
      call(api.payments.listPayments, { userId: ids.landlord, ...page(20) }),
    ],
  },
  {
    file: "G/listing-units.json",
    calls: ({ ids }) => [
      call(api.units.context, { listingId: ids.listings[0] }),
      call(api.units.mine, { listingId: ids.listings[0], ...page(10) }),
      call(api.units.history, { listingId: ids.listings[0], ...page(10) }),
    ],
    extra: ({ ids }) => ({ listingId: ids.listings[0] }),
  },
  {
    file: "G/listing-location.json",
    calls: ({ ids }) => [
      call(api.listings.getById, { id: ids.listings[0] }),
      call(api.geo.mine, { listingId: ids.listings[0] }),
      call(api.geo.capabilities, {}),
    ],
    extra: ({ ids }) => ({ listingId: ids.listings[0] }),
  },
];

let world: QaWorld;
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
  vi.stubEnv("MUX_TOKEN_ID", "qa-token");
  vi.stubEnv("MUX_TOKEN_SECRET", "qa-secret");
};
beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  world = await seedQaWorld(modules);
  await world.t.run((ctx) =>
    ctx.db.insert("listingVideos", {
      listingId: world.ids.listings[0],
      ownerId: world.ids.landlord,
      muxUploadId: "qa-upload",
      muxAssetId: "qa-asset",
      playbackId: "qa-playback",
      status: "ready",
      durationSeconds: 84,
      aspectRatio: "16:9",
      createdAt: QA_NOW - 2 * 86_400_000,
      updatedAt: QA_NOW - 2 * 86_400_000,
    }),
  );
  // An upload that never finished (the owner left the page mid-upload).
  await world.t.run((ctx) =>
    ctx.db.insert("listingVideos", {
      listingId: world.ids.listings[2],
      ownerId: world.ids.landlord,
      muxUploadId: "qa-upload-unfinished",
      status: "waiting_upload",
      createdAt: QA_NOW - 3_600_000,
      updatedAt: QA_NOW - 3_600_000,
    }),
  );
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function live(entry: Entry) {
  const results = await recordResults(world.as.landlord, entry.calls(world));
  return {
    ...(entry.extra?.(world) ?? {}),
    auth: {
      user: {
        id: world.auth.landlord.authUserId,
        name: qaPeople.landlord.name,
        email: qaPeople.landlord.email,
      },
    },
    results,
  };
}

describe("Area G QA fixtures match what the Convex functions return", () => {
  it.each(entries.map((entry) => [entry.file, entry] as const))(
    "%s",
    async (file, entry) => {
      const fixture = await live(entry);
      const path = join(root, file);
      if (recording) {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify(fixture, null, 2) + "\n");
      }
      expect(existsSync(path), `${file} is missing; run QA_RECORD=1`).toBe(true);
      const committed = JSON.parse(readFileSync(path, "utf8"));
      expect(Object.keys(committed.results).sort()).toEqual(
        Object.keys(fixture.results).sort(),
      );
      for (const [name, value] of Object.entries(fixture.results))
        expect(shapeOf(committed.results[name]), name).toEqual(shapeOf(value));
      expect(shapeOf(committed.auth)).toEqual(shapeOf(fixture.auth));
    },
  );
});
