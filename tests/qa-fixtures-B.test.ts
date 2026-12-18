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
import { api } from "../convex/_generated/api";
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
 * Area B QA fixtures (docs/qa-fixtures.md): the booking lifecycle on top of the
 * shared QA world, recorded through the real mutations. The owner sets a stay
 * policy and confirms Jordan's loft request, then, on `B_NOW`, blocks studio
 * dates, sends Priya a special offer on the bungalow and receives Priya's
 * studio request. Screens in `lib/qa/screens/B.tsx` pin their clock to
 * `B_NOW`, so expiry times read as they did when recorded.
 *
 * `QA_RECORD=1 npx vitest run tests/qa-fixtures-B.test.ts` rewrites the files.
 */
const modules = import.meta.glob("../convex/**/*.ts");
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));
const DAY = 86_400_000;
const QA_DAY = QA_NOW - (QA_NOW % DAY);
/** Sunday 3 January 2027, 15:00 UTC: the clock B screens are pinned to. */
const B_NOW = QA_DAY + 24 * DAY + 15 * 3_600_000;
const B_DAY = B_NOW - (B_NOW % DAY);
const root = join(__dirname, "fixtures", "qa");
const recording = process.env.QA_RECORD === "1";
const page = (numItems: number) => ({
  paginationOpts: { cursor: null, numItems },
});
const call = (ref: QaCallSpec["ref"], args: Record<string, unknown> = {}) => ({
  ref,
  args,
});

type Role = "landlord" | "tenant" | "traveler2";
type Ids = {
  loft: Id<"listings">;
  bungalow: Id<"listings">;
  studio: Id<"listings">;
  loftStay: Id<"bookingInquiries">;
  bungalowOffer: Id<"bookingInquiries">;
  studioRequest: Id<"bookingInquiries">;
  housingRequest: Id<"housingRequests"> | null;
};
type Entry = {
  file: string;
  role: Role;
  calls: (ids: Ids) => QaCallSpec[];
  extra?: (ids: Ids) => Record<string, unknown>;
};

const detail = (id: Id<"bookingInquiries">) => [
  call(api.bookings.get, { id }),
  call(api.bookings.changes, { id, ...page(10) }),
  call(api.bookings.events, { id, ...page(10) }),
  call(api.rentalTools.list, { inquiryId: id, ...page(5) }),
];

const entries: Entry[] = [
  {
    file: "B/account-traveler2.json",
    role: "traveler2",
    calls: () => [call(api.users.current), call(api.inbox.summary)],
  },
  {
    file: "B/inquiries-host.json",
    role: "landlord",
    calls: () => [call(api.inquiries.getMine, { as: "landlord", ...page(20) })],
  },
  {
    file: "B/stays-traveler.json",
    role: "tenant",
    calls: () => [call(api.inquiries.getMine, { as: "tenant", ...page(15) })],
  },
  {
    file: "B/stays-traveler2.json",
    role: "traveler2",
    calls: () => [call(api.inquiries.getMine, { as: "tenant", ...page(15) })],
  },
  {
    file: "B/offer-traveler.json",
    role: "traveler2",
    calls: (ids) => detail(ids.bungalowOffer),
    extra: (ids) => ({ inquiryId: ids.bungalowOffer }),
  },
  {
    file: "B/offer-host.json",
    role: "landlord",
    calls: (ids) => detail(ids.bungalowOffer),
    extra: (ids) => ({ inquiryId: ids.bungalowOffer }),
  },
  {
    file: "B/stay-confirmed-traveler.json",
    role: "tenant",
    calls: (ids) => detail(ids.loftStay),
    extra: (ids) => ({ inquiryId: ids.loftStay }),
  },
  {
    file: "B/request-host.json",
    role: "landlord",
    calls: (ids) => detail(ids.studioRequest),
    extra: (ids) => ({ inquiryId: ids.studioRequest }),
  },
  {
    file: "B/calendar.json",
    role: "landlord",
    calls: () => [
      call(api.availability.forOwner, {
        start: Date.UTC(2027, 0, 1),
        days: 31,
        ...page(12),
      }),
    ],
  },
  {
    file: "B/availability.json",
    role: "landlord",
    calls: (ids) => [
      call(api.listings.getById, { id: ids.studio }),
      call(api.availability.getByListing, { listingId: ids.studio }),
      call(api.calendarFeeds.getByListing, { listingId: ids.studio }),
      call(api.calendarFeeds.exportStatus, { listingId: ids.studio }),
    ],
    extra: (ids) => ({ listingId: ids.studio }),
  },
  {
    file: "B/stay-policy.json",
    role: "landlord",
    calls: (ids) => [call(api.bookings.stayPolicy, { listingId: ids.loft })],
    extra: (ids) => ({ listingId: ids.loft }),
  },
  {
    file: "B/request-page.json",
    role: "tenant",
    calls: (ids) => [call(api.listings.getById, { id: ids.loft })],
    extra: (ids) => ({ listingId: ids.loft }),
  },
  {
    file: "B/landlord-requests.json",
    role: "landlord",
    calls: () => [
      call(api.housingRequests.leadPreferences),
      call(api.housingRequests.inbox, page(20)),
      call(api.listingPerformance.properties, page(30)),
    ],
  },
];

let world: QaWorld;
let ids: Ids;
// Email is configured (and the provider mocked) so stay history reads as it
// does in production rather than "email not delivered".
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "re_qa_fixture");
  vi.stubEnv("EMAIL_FROM", "globe <stays@example.test>");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://globe.example.test");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};
sendEmail.mockResolvedValue({ data: { id: "qa-email" }, error: null });
beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  world = await seedQaWorld(modules);
  const { t, as } = world;
  const [loft, bungalow, studio] = world.ids.listings;
  // The loft's stay policy, then the owner confirms Jordan's loft request.
  await as.landlord.mutation(api.bookings.setStayPolicy, {
    listingId: loft,
    cancellationPolicy: "moderate",
    checkInInstructions:
      "Self check-in from 3 pm. The lockbox is left of the front door; the code arrives by message the day before. Covered parking space 14 is yours. Wi-Fi: SoCo-Loft, password on the fridge.",
  });
  const loftStay = await t.run(
    async (ctx) =>
      (await ctx.db
        .query("bookingInquiries")
        .filter((q) => q.eq(q.field("listingId"), loft))
        .first())!._id,
  );
  await as.landlord.mutation(api.inquiries.respond, {
    id: loftStay,
    decision: "accepted",
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  // Three weeks later: a cleaning block, an offer and a new request.
  vi.setSystemTime(B_NOW);
  await as.landlord.mutation(api.availability.addBlock, {
    listingId: studio,
    startDate: B_DAY + 2 * DAY,
    endDate: B_DAY + 6 * DAY,
    type: "unavailable",
    title: "Deep clean",
  });
  const priyaConversation = await t.run(
    async (ctx) =>
      (await ctx.db
        .query("conversations")
        .filter((q) => q.eq(q.field("listingId"), bungalow))
        .first())!._id,
  );
  const bungalowOffer = await as.landlord.mutation(api.inquiries.sendOffer, {
    conversationId: priyaConversation,
    moveIn: B_DAY + 5 * DAY,
    moveOut: B_DAY + 47 * DAY,
    occupants: 1,
    pets: true,
    monthlyRateCents: 320_000,
    message:
      "Hi Priya, the yard is fenced on all sides, so your dog is welcome. I can do $3,200 a month for these dates, utilities included.",
    clientRequestId: "6f1d0b8e-2c4a-4f3e-9a51-0b7c2e1d4a90",
  });
  const studioRequest = await as.traveler2.mutation(api.inquiries.create, {
    listingId: studio,
    moveIn: B_DAY + 12 * DAY,
    moveOut: B_DAY + 48 * DAY,
    occupants: 1,
    pets: false,
    message:
      "Hello! I'm a physical therapist on a five-week assignment at Dell Seton. Quiet, non-smoking, and happy to share references.",
    clientRequestId: "a3c9e2f4-7b1d-4c8e-8f02-5d6e7a8b9c01",
  });
  // A housing request from a traveler the owner hasn't met yet.
  const housingRequest = await as.traveler2.mutation(
    api.housingRequests.create,
    {
      userId: world.ids.traveler2,
      city: "Austin",
      state: "TX",
      moveInDate: B_DAY + 60 * DAY,
      duration: 3,
      maxBudget: 3600,
      bedrooms: 2,
      petFriendly: true,
      occupants: 2,
      workplace: "Dell Seton Medical Center",
      description:
        "Two travel therapists sharing a two-bedroom near downtown from March. One small, house-trained dog.",
    },
  );
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  ids = {
    loft,
    bungalow,
    studio,
    loftStay,
    bungalowOffer,
    studioRequest,
    housingRequest,
  };
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function live(entry: Entry) {
  const results = await recordResults(world.as[entry.role], entry.calls(ids));
  const person = qaPeople[entry.role];
  return {
    ...(entry.extra?.(ids) ?? {}),
    clock: B_NOW,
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

describe("Area B QA fixtures match what the Convex functions return", () => {
  it.each(entries.map((entry) => [entry.file, entry] as const))(
    "%s",
    async (file, entry) => {
      const fixture = await live(entry);
      const path = join(root, file);
      if (recording) {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify(fixture, null, 2) + "\n");
      }
      expect(existsSync(path), `${file} is missing; run QA_RECORD=1`).toBe(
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

  it("records the states the screens show", () => {
    expect(ids.housingRequest).not.toBeNull();
    return Promise.all([
      world.as.traveler2
        .query(api.bookings.get, { id: ids.bungalowOffer })
        .then((offer) => {
          expect(offer.inquiry.status).toBe("offered");
          expect(offer.arrival).toBeNull();
        }),
      world.as.tenant
        .query(api.bookings.get, { id: ids.loftStay })
        .then((stay) => {
          expect(stay.inquiry.status).toBe("accepted");
          expect(stay.arrival?.address).toBe("1402 S Congress Ave");
        }),
    ]);
  });
});
