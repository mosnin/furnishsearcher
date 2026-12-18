import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  QA_NOW,
  qaPeople,
  recordResults,
  seedQaWorld,
  shapeOf,
  type QaWorld,
} from "./helpers/qa-world";

/**
 * Area C QA fixtures (docs/qa-fixtures.md): an open thread between the Austin
 * owner and a traveler, with a confirmed stay, recorded from the real Convex
 * functions. Normal runs check the committed JSON still has the live shapes;
 * `QA_RECORD=1 npx vitest run tests/qa-fixtures-C.test.ts` rewrites it.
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
const MINUTE = 60_000;
const DAY = 86_400_000;

let world: QaWorld;
let conversationId: Id<"conversations">;
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};

/**
 * The seed sends everything at QA_NOW. Spread the loft thread over three days
 * the way a real exchange runs, then have the owner confirm the stay and the
 * two sides close the loop, through the real mutations.
 */
async function extendLoftThread() {
  const { t, ids, as } = world;
  const [loft] = ids.listings;
  const seeded = await t.run(async (ctx) =>
    (await ctx.db.query("messages").collect()).filter((m) => m.listingId === loft),
  );
  conversationId = seeded[0].conversationDocId!;
  const times = [QA_NOW - 2 * DAY, QA_NOW - 2 * DAY + 38 * MINUTE, QA_NOW - DAY];
  await t.run(async (ctx) => {
    for (const [index, message] of seeded.entries())
      await ctx.db.patch(message._id, { createdAt: times[index] ?? QA_NOW });
    for (const event of await ctx.db.query("bookingEvents").collect())
      await ctx.db.patch(event._id, { createdAt: times[2] });
  });
  const inquiryId = (await t.run((ctx) => ctx.db.query("bookingInquiries").first()))!
    ._id;
  // convex-test never moves time backwards, so later steps run after QA_NOW.
  vi.setSystemTime(QA_NOW + 2 * 60 * MINUTE);
  await as.landlord.mutation(api.inquiries.respond, {
    id: inquiryId,
    decision: "accepted",
  });
  vi.setSystemTime(QA_NOW + 2 * 60 * MINUTE + 4 * MINUTE);
  await as.landlord.mutation(api.messages.sendMessage, {
    senderId: ids.landlord,
    receiverId: ids.tenant,
    listingId: loft,
    content:
      "I've confirmed January 10 to April 11 and blocked the calendar. I'll send check-in instructions the week before you arrive.",
    origin: "inbox",
  });
  vi.setSystemTime(QA_NOW + 5 * 60 * MINUTE);
  await as.tenant.mutation(api.messages.sendMessage, {
    senderId: ids.tenant,
    receiverId: ids.landlord,
    listingId: loft,
    content: "Thank you, Maya. Is there a spare key for a second parking pass?",
    origin: "inbox",
  });
}

type Entry = { file: string; role: "landlord" | "tenant" };
const entries: Entry[] = [
  { file: "C/thread-landlord.json", role: "landlord" },
  { file: "C/thread-tenant.json", role: "tenant" },
];

beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  world = await seedQaWorld(modules);
  await extendLoftThread();
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function live(entry: Entry) {
  const results = await recordResults(world.as[entry.role], [
    { ref: api.users.current, args: {} },
    { ref: api.inbox.summary, args: {} },
    { ref: api.inbox.list, args: { folder: "all", ...page(20) } },
    { ref: api.inbox.conversation, args: { id: conversationId } },
    { ref: api.messages.listMessages, args: { conversationId, ...page(50) } },
    { ref: api.messages.threadEvents, args: { conversationId } },
    { ref: api.threadContext.get, args: { conversationId } },
    // The owner's special offer starts from the traveler's request.
    { ref: api.threadContext.inquiries, args: { conversationId, ...page(10) } },
    { ref: api.messageTemplates.getSettings, args: {} },
  ]);
  const person = qaPeople[entry.role];
  return {
    conversationId,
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

describe("area C QA fixtures match what the Convex functions return", () => {
  it.each(entries.map((entry) => [entry.file, entry] as const))(
    "%s",
    async (file, entry) => {
      const fixture = await live(entry);
      // The thread shows the confirmed stay inline, between the messages.
      const events = fixture.results["messages:threadEvents"] as {
        action: string;
      }[];
      expect(events.map((e) => e.action)).toEqual(["inquiry_created", "confirmed"]);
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
