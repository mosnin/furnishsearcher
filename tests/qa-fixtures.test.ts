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
 * QA fixture contract (docs/qa-fixtures.md). Each entry below is a fixture file
 * the QA screens load. The test runs the real Convex functions against the QA
 * world and checks the committed JSON still has the shape they return, so a
 * backend change that would make a screenshot lie fails here first.
 *
 * `QA_RECORD=1 npx vitest run tests/qa-fixtures.test.ts` rewrites the files.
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

type Role = "landlord" | "tenant" | "admin" | null;
type Entry = {
  file: string;
  role: Role;
  calls: (world: QaWorld) => QaCallSpec[];
  /** Extra top-level keys a screen reads (for example a route id). */
  extra?: (world: QaWorld) => Record<string, unknown>;
};
const call = (ref: QaCallSpec["ref"], args: Record<string, unknown> = {}) => ({
  ref,
  args,
});

const entries: Entry[] = [
  ...(["landlord", "tenant", "admin"] as const).map((role) => ({
    file: `QA/account-${role}.json`,
    role,
    calls: () => [call(api.users.current), call(api.inbox.summary)],
  })),
  { file: "QA/signed-out.json", role: null, calls: () => [] },
  {
    file: "D/shell-landlord-home.json",
    role: "landlord",
    calls: () => [
      call(api.ownerDirectory.list, page(5)),
      call(api.listingPerformance.report, { days: 30, refreshKey: "qa" }),
      call(api.ownerTasks.account, { refresh: 0 }),
      call(api.ownerTasks.listings, page(10)),
    ],
  },
  {
    file: "G/landlord-listings.json",
    role: "landlord",
    calls: () => [
      call(api.ownerDirectory.list, {
        keyword: "",
        city: "",
        state: "",
        status: "all",
        includeHiddenUnits: true,
        ...page(10),
      }),
      call(api.identity.mine),
    ],
  },
  {
    file: "C/inbox.json",
    role: "landlord",
    calls: () => [call(api.inbox.list, { folder: "all", ...page(20) })],
  },
  {
    file: "B/inquiries.json",
    role: "tenant",
    calls: () => [call(api.inquiries.getMine, { as: "tenant", ...page(20) })],
  },
  {
    file: "E/admin-overview.json",
    role: "admin",
    calls: () => [
      call(api.listings.getAll),
      call(api.adminAccounts.list, page(5)),
    ],
  },
  {
    file: "F/market-insights.json",
    role: null,
    calls: () => [
      call(api.marketInsights.overview),
      call(api.analytics.getPricesByCity),
    ],
  },
  {
    file: "F2/listing-detail.json",
    role: "tenant",
    calls: ({ ids }) => [
      call(api.listings.getById, { id: ids.listings[0] }),
      call(api.saved.isSaved, { tenantId: ids.tenant, listingId: ids.listings[0] }),
      call(api.listings.getFeatured),
      call(api.availability.getByListing, { listingId: ids.listings[0] }),
      call(api.reviews.getAverageRating, {
        landlordId: ids.landlord,
        listingId: ids.listings[0],
      }),
      call(api.responsiveness.publicTime, { listingId: ids.listings[0] }),
      call(api.reviews.listPublic, { listingId: ids.listings[0], ...page(10) }),
      call(api.phoneContacts.availability, { listingId: ids.listings[0] }),
      call(api.media.forListing, { listingId: ids.listings[0] }),
    ],
    extra: ({ ids }) => ({ listingId: ids.listings[0] }),
  },
  {
    file: "I/tenant-home.json",
    role: "tenant",
    calls: ({ ids }) => [
      call(api.saved.summary),
      call(api.savedSearches.getByUser, { userId: ids.tenant }),
      call(api.housingRequests.getByUser, { userId: ids.tenant }),
      call(api.listings.getFeatured),
      call(api.travelerDashboard.account, { refreshKey: "qa" }),
      call(api.travelerDashboard.stays, { refreshKey: "qa", ...page(10) }),
    ],
  },
  {
    file: "A/search.json",
    role: null,
    calls: () => [
      call(api.recommendations.status),
      call(api.geo.indexStatus),
      call(api.search.listings, {
        city: "Austin",
        state: "TX",
        sort: "newest",
        ...page(24),
      }),
    ],
  },
];

let world: QaWorld;
// The publication helper unstubs env after each test; billing mode (and so
// "live" listings) depends on these.
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};
beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  world = await seedQaWorld(modules);
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function live(entry: Entry) {
  const caller = entry.role ? world.as[entry.role] : world.t;
  const results = await recordResults(caller, entry.calls(world));
  const person = entry.role ? qaPeople[entry.role] : null;
  return {
    ...(entry.extra?.(world) ?? {}),
    auth:
      entry.role && person
        ? {
            user: {
              id: world.auth[entry.role].authUserId,
              name: person.name,
              email: person.email,
            },
          }
        : null,
    results,
  };
}

describe("QA fixtures match what the Convex functions return", () => {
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
