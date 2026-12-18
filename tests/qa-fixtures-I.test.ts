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
import { getFunctionName } from "convex/server";
import { api } from "../convex/_generated/api";
import { authUser } from "./helpers/auth";
import {
  QA_NOW,
  localizePhotos,
  qaPeople,
  recordResults,
  seedQaWorld,
  shapeOf,
  type QaCallSpec,
  type QaWorld,
} from "./helpers/qa-world";

/**
 * Area I fixtures for the QA screens in lib/qa/screens/I.tsx (account,
 * onboarding and traveler dashboards). Same contract as tests/qa-fixtures.test.ts:
 * the committed JSON must keep the shape the real Convex functions return.
 * `QA_RECORD=1 npx vitest run tests/qa-fixtures-I.test.ts` rewrites the files.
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
const DAY = 86_400_000;
const QA_DAY = Date.UTC(2026, 11, 10);
const page = (numItems: number) => ({
  paginationOpts: { cursor: null, numItems },
});
const call = (ref: QaCallSpec["ref"], args: Record<string, unknown> = {}) => ({
  ref,
  args,
});

type Role = "landlord" | "tenant";
type Entry = {
  file: string;
  role: Role | "newcomer";
  calls: (world: QaWorld) => QaCallSpec[];
  /** Mutation answers the screen needs (recorded by running the mutation). */
  mutations?: (world: Extra) => Promise<Record<string, unknown>>;
};
type Extra = QaWorld & { newcomer: Awaited<ReturnType<typeof authUser>> };

const entries: Entry[] = [
  {
    // The wishlist and the dashboard "Saved rentals" page read the same query.
    file: "I/saved.json",
    role: "tenant",
    calls: () => [call(api.saved.mine, page(18))],
  },
  {
    file: "I/tenant-searches.json",
    role: "tenant",
    calls: () => [call(api.savedSearches.mine, page(20))],
  },
  {
    file: "I/profile-tenant.json",
    role: "tenant",
    calls: ({ ids }) => [
      call(api.users.current),
      call(api.profileImages.mine),
      call(api.emailContacts.settings),
      call(api.inboundEmails.mine, page(10)),
      call(api.reviews.listPublic, { travelerId: ids.tenant, ...page(10) }),
      call(api.savedSearches.getByUser, { userId: ids.tenant }),
      call(api.housingRequests.getByUser, { userId: ids.tenant }),
    ],
  },
  {
    file: "I/profile-landlord.json",
    role: "landlord",
    calls: ({ ids }) => [
      call(api.users.current),
      call(api.profileImages.mine),
      call(api.phoneContacts.settings),
      call(api.emailContacts.settings),
      call(api.inboundEmails.mine, page(10)),
      call(api.reviews.listPublic, { landlordId: ids.landlord, ...page(10) }),
    ],
  },
  {
    file: "I/lead-email-preferences.json",
    role: "landlord",
    calls: ({ ids }) => [
      call(api.housingRequests.leadPreferences),
      call(api.listingPerformance.properties, page(30)),
      call(api.leadNotifications.preferences, { listingId: ids.listings[0] }),
    ],
  },
  {
    // A person signed in for the first time who has not chosen an account type.
    file: "I/onboarding.json",
    role: "newcomer",
    calls: () => [call(api.users.current)],
    mutations: async ({ newcomer }) => ({
      [getFunctionName(api.users.ensureCurrent)]: await newcomer.as.mutation(
        api.users.ensureCurrent,
        {},
      ),
    }),
  },
];

let world: Extra;
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};
const newcomerPerson = {
  name: "Alex Morgan",
  email: "alex.morgan@example.test",
};

beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  const base = await seedQaWorld(modules);
  const { as, ids, t } = base;
  const [loft] = ids.listings;
  // A fuller traveler: a profile people would really fill in, a dated search
  // and a wishlist entry whose listing stopped being public.
  await as.tenant.mutation(api.users.updateProfile, {
    userId: ids.tenant,
    firstName: "Jordan",
    lastName: "Lee",
    displayName: "Jordan Lee",
    phone: "+15125550142",
    city: "Denver",
    state: "CO",
    zip: "80205",
    hometown: "Boulder, CO",
    occupation: "Travel nurse (ICU)",
    company: "Front Range Health",
    bio: "ICU travel nurse on 13-week contracts. Quiet, non-smoking, and I keep a tidy kitchen. Looking for a furnished one-bedroom close to the hospital with parking.",
  });
  await as.landlord.mutation(api.users.updateProfile, {
    userId: ids.landlord,
    firstName: "Maya",
    lastName: "Chen",
    displayName: "Maya Chen",
    city: "Austin",
    state: "TX",
    zip: "78704",
    occupation: "Property owner",
    bio: "I host furnished monthly stays in South Austin, mostly for travel nurses and visiting researchers.",
  });
  await as.tenant.mutation(api.savedSearches.save, {
    userId: ids.tenant,
    name: "Denver spring contract",
    city: "Denver",
    state: "CO",
    minPrice: 1500,
    maxPrice: 2800,
    bedrooms: 1,
    moveIn: QA_DAY + 90 * DAY,
    moveOut: QA_DAY + 181 * DAY,
    petFriendly: false,
    parkingIncluded: true,
    emailAlerts: false,
  });
  await as.tenant.mutation(api.saved.save, {
    tenantId: ids.tenant,
    listingId: loft,
  });
  await t.run(async (ctx) => {
    await ctx.db.patch(loft, { status: "inactive" });
  });
  const newcomer = await authUser(t, newcomerPerson);
  world = { ...base, newcomer };
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function live(entry: Entry) {
  const caller =
    entry.role === "newcomer" ? world.newcomer.as : world.as[entry.role];
  const results = {
    ...(await recordResults(caller, entry.calls(world))),
    ...(localizePhotos((await entry.mutations?.(world)) ?? {}) as object),
  };
  const person =
    entry.role === "newcomer" ? newcomerPerson : qaPeople[entry.role];
  const id =
    entry.role === "newcomer"
      ? world.newcomer.authUserId
      : world.auth[entry.role].authUserId;
  return {
    auth: { user: { id, name: person.name, email: person.email } },
    results,
  };
}

describe("Area I QA fixtures match what the Convex functions return", () => {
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

  it("records a traveler whose wishlist keeps an unavailable listing", async () => {
    const saved = await world.as.tenant.query(api.saved.mine, page(18));
    expect(saved.page.length).toBe(3);
    expect(saved.page.filter((entry) => entry.listing === null)).toHaveLength(
      1,
    );
  });

  it("records a first sign-in that still has to choose an account type", async () => {
    const fixture = JSON.parse(
      readFileSync(join(root, "I/onboarding.json"), "utf8"),
    );
    expect(fixture.results["users:ensureCurrent"].status).toBe("pending_type");
  });
});
