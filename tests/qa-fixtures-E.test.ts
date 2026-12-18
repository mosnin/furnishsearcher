import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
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
 * Area E QA fixtures (docs/qa-fixtures.md), recorded from the real Convex
 * functions over the QA world plus the trust-and-safety data the admin
 * consoles show: a suspension, waitlist sign-ups, an invite, a support case
 * with a staff reply, and reviews in moderation.
 *
 * `QA_RECORD=1 npx vitest run tests/qa-fixtures-E.test.ts` rewrites the files.
 */
const modules = import.meta.glob("../convex/**/*.ts");
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));
const root = join(__dirname, "fixtures", "qa", "E");
const recording = process.env.QA_RECORD === "1";
const DAY = 86_400_000;
const page = (numItems: number) => ({
  paginationOpts: { cursor: null, numItems },
});
const call = (ref: QaCallSpec["ref"], args: Record<string, unknown> = {}) => ({
  ref,
  args,
});

type Role = "landlord" | "tenant" | "admin";
type Entry = {
  file: string;
  role: Role;
  calls: (world: QaWorld, extra: Seeded) => QaCallSpec[];
  extra?: (world: QaWorld, extra: Seeded) => Record<string, unknown>;
};
type Seeded = { caseId: Id<"supportCases">; reviewId: Id<"reviews"> };

const entries: Entry[] = [
  {
    file: "admin-home.json",
    role: "admin",
    calls: () => [
      call(api.admin.overview),
      call(api.admin.listings, { status: "pending", ...page(10) }),
      call(api.admin.users, page(5)),
    ],
  },
  {
    file: "admin-users.json",
    role: "admin",
    calls: () => [
      call(api.admin.users, {
        role: "all",
        status: "all",
        search: "",
        ...page(20),
      }),
    ],
  },
  {
    file: "admin-listings.json",
    role: "admin",
    calls: () => [call(api.admin.listings, page(25))],
  },
  {
    file: "admin-reports.json",
    role: "admin",
    calls: () => [
      call(api.admin.overview),
      call(api.analytics.getPlatformStats),
      call(api.analytics.getPropertyTypeDistribution),
    ],
  },
  {
    file: "admin-audit.json",
    role: "admin",
    calls: () => [call(api.admin.auditLog, page(30))],
  },
  {
    file: "admin-waitlist.json",
    role: "admin",
    calls: () => [call(api.admin.waitlist, { status: "waiting", ...page(25) })],
  },
  {
    file: "admin-bookings.json",
    role: "admin",
    calls: () => [call(api.admin.bookings, page(25))],
  },
  {
    file: "admin-reviews.json",
    role: "admin",
    calls: () => [call(api.reviews.queue, { view: "pending", ...page(10) })],
  },
  {
    file: "admin-support.json",
    role: "admin",
    calls: () => [call(api.support.queue, { status: "open", ...page(20) })],
  },
  {
    file: "support-case-staff.json",
    role: "admin",
    calls: (_, { caseId }) => [
      call(api.support.get, { id: caseId }),
      call(api.support.replies, { id: caseId, ...page(20) }),
      call(api.support.audit, { id: caseId, ...page(20) }),
    ],
    extra: (_, { caseId }) => ({ caseId }),
  },
  {
    file: "support-mine.json",
    role: "tenant",
    calls: () => [call(api.support.mine, page(20))],
  },
  {
    file: "reviews-mine.json",
    role: "tenant",
    calls: (_, { reviewId }) => [
      call(api.reviews.mine, page(10)),
      call(api.reviews.actions, { id: reviewId }),
      call(api.reviews.received, page(10)),
      call(api.reviewNotices.mine, page(10)),
      call(api.reviewInvitations.properties, page(10)),
      call(api.reviewInvitations.list, { direction: "sent", ...page(10) }),
    ],
  },
  {
    file: "housing-requests.json",
    role: "tenant",
    calls: () => [call(api.housingRequests.getMine, page(20))],
  },
];

let world: QaWorld;
let seeded: Seeded;
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};
const settle = () => world.t.finishAllScheduledFunctions(vi.runAllTimers);

beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  world = await seedQaWorld(modules);
  await settle();
  const { t, ids, as } = world;
  const [loft, bungalow] = ids.listings;

  // Waitlist sign-ups; the oldest is invited through the real mutation.
  const waitlist = await t.run(async (ctx) => {
    const rows = [
      {
        email: "ana.torres@example.test",
        name: "Ana Torres",
        role: "guest" as const,
        city: "Denver",
        source: "instagram",
      },
      {
        email: "ben.okafor@example.test",
        name: "Ben Okafor",
        role: "host" as const,
        city: "Austin",
        source: "referral",
        referredBy: "maya.chen@example.test",
      },
      {
        email: "chloe.martin@example.test",
        role: "both" as const,
        city: "Nashville",
      },
      {
        email: "diego.alvarez@example.test",
        name: "Diego Alvarez",
        role: "guest" as const,
        source: "newsletter",
      },
    ];
    const out: Id<"waitlist">[] = [];
    for (const [index, row] of rows.entries())
      out.push(
        await ctx.db.insert("waitlist", {
          ...row,
          status: "waiting",
          createdAt: QA_NOW - (10 - index) * DAY,
        }),
      );
    return out;
  });
  await as.admin.mutation(api.admin.inviteFromWaitlist, {
    waitlistId: waitlist[0],
  });

  // A suspension with a reason, and a role change, both audited.
  vi.advanceTimersByTime(60_000);
  await as.admin.mutation(api.admin.suspendUser, {
    userId: ids.traveler2,
    reason:
      "Asked three hosts to pay a deposit by wire transfer outside globe.",
  });
  vi.advanceTimersByTime(60_000);

  // A support case from the traveler, answered by staff and placed in review.
  const caseId = await as.tenant.mutation(api.support.submitContact, {
    name: qaPeople.tenant.name,
    email: qaPeople.tenant.email,
    subject: "Landlord Support",
    message:
      "The host of the South Congress loft asked me to confirm my move-in date by text instead of in the app. Is that allowed?",
  });
  vi.advanceTimersByTime(60_000);
  await as.admin.mutation(api.support.reply, {
    id: caseId,
    body: "Thanks for checking. Keep the conversation in globe messages so we can help if anything goes wrong.",
    internal: false,
  });
  await as.admin.mutation(api.support.review, {
    id: caseId,
    status: "reviewing",
    note: "Asked the host to keep scheduling in app messages.",
  });

  // Reviews: one waiting for moderation, one published with a host response.
  const reviewId = await t.run(async (ctx) => {
    const pending = await ctx.db.insert("reviews", {
      listingId: loft,
      landlordId: ids.landlord,
      reviewerId: ids.tenant,
      kind: "property",
      rating: 5,
      title: "Quiet, spotless and close to the hospital",
      comment:
        "Stayed for a 13-week contract. The loft was exactly as pictured, the bed was comfortable after night shifts and Maya answered within the hour every time.",
      phone: "+1 512 555 0142",
      stayStart: Date.UTC(2026, 7, 3),
      stayEnd: Date.UTC(2026, 10, 2),
      stayEvidence:
        "Arranged by phone after meeting at the hospital housing fair. Paid rent by bank transfer each month.",
      experienceConfirmed: true,
      status: "pending",
      revision: 1,
      counted: false,
      createdAt: QA_NOW - 2 * DAY,
      updatedAt: QA_NOW - 2 * DAY,
    });
    await ctx.db.insert("reviews", {
      listingId: bungalow,
      landlordId: ids.landlord,
      reviewerId: ids.tenant,
      kind: "property",
      rating: 4,
      title: "Great yard, a little street noise",
      comment:
        "Lovely bungalow with a fenced yard. Weekend mornings can be loud from the café next door, but the bedroom faces the back.",
      phone: "+1 512 555 0142",
      stayStart: Date.UTC(2026, 2, 1),
      stayEnd: Date.UTC(2026, 5, 1),
      stayEvidence:
        "Booked through a travel nurse agency, confirmed by the host by email.",
      experienceConfirmed: true,
      status: "approved",
      revision: 1,
      counted: false,
      createdAt: QA_NOW - 120 * DAY,
      updatedAt: QA_NOW - 110 * DAY,
    });
    return pending;
  });
  // A second, untouched case so the open queue has something to show.
  await as.landlord.mutation(api.support.submitContact, {
    name: qaPeople.landlord.name,
    email: qaPeople.landlord.email,
    subject: "Technical Issue",
    message:
      "My calendar link from Airbnb stopped syncing on Monday. Blocked dates are not showing on the Barton Hills bungalow.",
  });
  // The never-approved fourth listing has a revision waiting for review, and
  // earlier staff history fills the audit log.
  await t.run(async (ctx) => {
    await ctx.db.patch(ids.listings[3], {
      status: "pending",
      approvalStatus: "pending",
    });
    const history = [
      {
        actorId: ids.landlord,
        action: "role.select",
        targetId: ids.landlord,
        detail: { from: "pending", to: "landlord" },
        at: 118,
      },
      {
        actorId: ids.admin,
        action: "listing.hold",
        targetType: "listings",
        targetId: bungalow,
        detail: { caseId, note: "Photos showed a different address." },
        at: 40,
      },
      {
        actorId: ids.admin,
        action: "listing.release",
        targetType: "listings",
        targetId: bungalow,
        detail: { caseId, note: "Owner replaced the photos." },
        at: 39,
      },
      {
        actorId: ids.admin,
        action: "role.change",
        targetId: ids.traveler2,
        detail: { from: "landlord", to: "tenant" },
        at: 12,
      },
    ];
    for (const row of history)
      await ctx.db.insert("auditLog", {
        actorId: row.actorId,
        action: row.action,
        targetType: row.targetType ?? "users",
        targetId: row.targetId,
        detail: JSON.stringify(row.detail),
        createdAt: QA_NOW - row.at * DAY,
      });
  });
  await t.mutation(internal.marketSupply.refresh, {});
  await settle();
  seeded = { caseId, reviewId };
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function live(entry: Entry) {
  const results = await recordResults(
    world.as[entry.role],
    entry.calls(world, seeded),
  );
  const person = qaPeople[entry.role];
  return {
    ...(entry.extra?.(world, seeded) ?? {}),
    auth: {
      user: {
        id: world.auth[entry.role].authUserId,
        name: person.name,
        email: person.email,
      },
    },
    results,
  };
}

describe("area E QA fixtures match what the Convex functions return", () => {
  it.each(entries.map((entry) => [entry.file, entry] as const))(
    "E/%s",
    async (file, entry) => {
      const fixture = await live(entry);
      const path = join(root, file);
      if (recording) {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify(fixture, null, 2) + "\n");
      }
      expect(existsSync(path), `E/${file} is missing; run QA_RECORD=1`).toBe(
        true,
      );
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
