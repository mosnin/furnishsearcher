import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { notify, type NotificationInput } from "../convex/lib/notify";
import {
  QA_NOW,
  qaPeople,
  recordResults,
  seedQaWorld,
  shapeOf,
  type QaWorld,
} from "./helpers/qa-world";

/**
 * Area D QA fixtures (docs/qa-fixtures.md), recorded from the real Convex
 * functions over the shared QA world. Notifications are written through
 * `notify()`, the same helper the booking, messaging and listing flows call.
 *
 * `QA_RECORD=1 npx vitest run tests/qa-fixtures-D.test.ts` rewrites the files.
 */
const modules = import.meta.glob("../convex/**/*.ts");
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));
const root = join(__dirname, "fixtures", "qa", "D");
const recording = process.env.QA_RECORD === "1";
const MINUTE = 60_000;
const page = (numItems: number) => ({ cursor: null, numItems });

let world: QaWorld;
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};

/** Writes one notification as if it happened `minutesAgo` before QA_NOW. */
async function at(
  minutesAgo: number,
  input: NotificationInput,
  read = false,
) {
  const id = await world.t.run((ctx) => notify(ctx, input));
  // convex-test runs functions on its own clock, so place the row in time here.
  if (id)
    await world.t.run((ctx) =>
      ctx.db.patch(id, { createdAt: QA_NOW - minutesAgo * MINUTE, read }),
    );
}

beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  world = await seedQaWorld(modules);
  // Seeding sends real messages and stay requests, which now notify through
  // C's and B's flows. Clear those rows so the fixtures hold only the curated
  // mix below.
  await world.t.run(async (ctx) => {
    for (const row of await ctx.db.query("notifications").collect())
      await ctx.db.delete(row._id);
  });
  const { ids } = world;
  const conversations = await world.t.run((ctx) =>
    ctx.db.query("conversations").collect(),
  );
  const thread = (tenantId: Id<"users">) =>
    conversations.find((c) => c.tenantId === tenantId)!._id;
  const studio = ids.listings[2];
  // Property owner (Maya).
  await at(
    4 * 24 * 60,
    {
      userId: ids.landlord,
      kind: "support_reply",
      title: "Support replied to your request",
      body: "We updated the billing address on your account. Reply here if anything else looks off.",
      href: "/dashboard/support",
    },
    true,
  );
  await at(
    26 * 60,
    {
      userId: ids.landlord,
      kind: "listing_approved",
      title: "Mueller garden studio is approved",
      body: "It now appears in search for travelers looking in Austin.",
      href: `/dashboard/landlord/listings/${studio}/edit`,
    },
    true,
  );
  await at(95, {
    userId: ids.landlord,
    kind: "inquiry_new",
    title: "New stay request for Sunlit South Congress loft",
    body: "Jordan Lee asked for January 10 to April 11, one guest, no pets.",
    href: "/dashboard/landlord/requests",
  });
  await at(12, {
    userId: ids.landlord,
    kind: "message",
    title: "Priya Shah sent you a message",
    body: "Is the yard fenced on all sides? I travel with a small dog.",
    href: `/dashboard/messages?conv=${thread(ids.traveler2)}`,
    groupKey: `message:${thread(ids.traveler2)}`,
  });
  // Traveler (Jordan).
  await at(
    3 * 60,
    {
      userId: ids.tenant,
      kind: "inquiry_sent",
      title: "Stay request sent",
      body: "Sunlit South Congress loft, January 10 to April 11. You will hear here when Maya replies.",
      href: "/dashboard/inquiries",
    },
    true,
  );
  await at(40, {
    userId: ids.tenant,
    kind: "housing_match",
    title: "2 rentals match your housing request",
    body: "Furnished one-bedroom in Austin, up to $3,000 a month.",
    href: "/dashboard/housing-requests",
  });
  await at(6, {
    userId: ids.tenant,
    kind: "message",
    title: "Maya Chen replied about Sunlit South Congress loft",
    body: "Hi Jordan, yes, those dates are open. Parking is covered and the desk faces the window.",
    href: `/dashboard/messages?conv=${thread(ids.tenant)}`,
    groupKey: `message:${thread(ids.tenant)}`,
  });
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

type Role = "landlord" | "tenant";

/** `notifications:*` as the bell and the page call them. */
async function notificationResults(role: Role) {
  const as = world.as[role];
  const all = await as.query(api.notifications.list, {
    paginationOpts: page(20),
  });
  const unread = await as.query(api.notifications.list, {
    paginationOpts: page(20),
    unreadOnly: true,
  });
  return {
    "notifications:unreadCount": await as.query(
      api.notifications.unreadCount,
      {},
    ),
    // The page asks with `unreadOnly`; the bell asks for 6 without it.
    "notifications:list": {
      $cases: [{ args: { unreadOnly: true }, result: unread }],
      $default: all,
    },
  };
}

const auth = (role: Role) => ({
  user: {
    id: world.auth[role].authUserId,
    name: qaPeople[role].name,
    email: qaPeople[role].email,
  },
});

const entries: {
  file: string;
  build: () => Promise<{ auth: unknown; results: Record<string, unknown> }>;
}[] = [
  {
    file: "notifications-landlord.json",
    build: async () => ({
      auth: auth("landlord"),
      results: await notificationResults("landlord"),
    }),
  },
  {
    file: "notifications-tenant.json",
    build: async () => ({
      auth: auth("tenant"),
      results: await notificationResults("tenant"),
    }),
  },
  {
    file: "settings-landlord.json",
    build: async () => ({
      auth: auth("landlord"),
      results: {
        ...(await recordResults(world.as.landlord, [
          { ref: api.emailContacts.settings, args: {} },
          { ref: api.housingRequests.leadPreferences, args: {} },
          { ref: api.listingPerformance.properties, args: { paginationOpts: page(30) } },
          { ref: api.inboundEmails.mine, args: { paginationOpts: page(10) } },
        ])),
      },
    }),
  },
];

describe("area D QA fixtures match what the Convex functions return", () => {
  it.each(entries.map((entry) => [entry.file, entry] as const))(
    "%s",
    async (file, entry) => {
      const fixture = await entry.build();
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

  it("records a realistic unread mix", async () => {
    const landlord = await notificationResults("landlord");
    expect(landlord["notifications:unreadCount"]).toBe(2);
    expect(landlord["notifications:list"].$default.page).toHaveLength(4);
    const tenant = await notificationResults("tenant");
    expect(tenant["notifications:unreadCount"]).toBe(2);
  });
});
