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
 * Area F2's QA fixtures (docs/qa-fixtures.md): the public owner profile and a
 * traveler profile, recorded from the real Convex functions over the QA world.
 * `QA_RECORD=1 npx vitest run tests/qa-fixtures-F2.test.ts` rewrites them.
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
const page = (numItems: number) => ({
  paginationOpts: { cursor: null, numItems },
});
const call = (ref: QaCallSpec["ref"], args: Record<string, unknown> = {}) => ({
  ref,
  args,
});

type Role = "landlord" | "tenant" | null;
const entries: {
  file: string;
  role: Role;
  calls: (world: QaWorld) => QaCallSpec[];
  extra: (world: QaWorld) => Record<string, unknown>;
}[] = [
  {
    file: "F2/landlord-profile.json",
    role: null,
    calls: ({ ids }) => [
      call(api.users.getPublicProfile, { userId: ids.landlord }),
      call(api.publicOwnerListings.list, {
        landlordId: ids.landlord,
        ...page(10),
      }),
      call(api.reviews.getAverageRating, { landlordId: ids.landlord }),
      call(api.reviews.listPublic, { landlordId: ids.landlord, ...page(10) }),
    ],
    extra: ({ ids }) => ({ landlordId: ids.landlord }),
  },
  {
    file: "F2/traveler-profile.json",
    role: "landlord",
    calls: ({ ids }) => [
      call(api.reviews.travelerProfile, { id: ids.tenant }),
      call(api.reviews.listPublic, { travelerId: ids.tenant, ...page(10) }),
    ],
    extra: ({ ids }) => ({ travelerId: ids.tenant }),
  },
];

let world: QaWorld;
const stubEnv = () => {
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CREEM_API_KEY", "creem_test_publication_fixture");
};
beforeAll(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(QA_NOW);
  stubEnv();
  world = await seedQaWorld(modules);
  // Profile text the owner and traveler would have written during onboarding.
  await world.t.run(async (ctx) => {
    await ctx.db.patch(world.ids.landlord, {
      city: "Austin",
      state: "TX",
      bio: "I host traveling nurses and visiting faculty in South Austin. Each home has a dedicated desk, fast WiFi and a stocked kitchen, and I answer messages the same day.",
    });
    await ctx.db.patch(world.ids.tenant, {
      city: "Denver",
      state: "CO",
      occupation: "Travel nurse",
      company: "St. David's South",
      bio: "ICU nurse on a 13-week contract. Quiet, non-smoking and usually on day shifts.",
    });
  });
});
beforeEach(stubEnv);
afterAll(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function live(entry: (typeof entries)[number]) {
  const caller = entry.role ? world.as[entry.role] : world.t;
  const results = await recordResults(caller, entry.calls(world));
  const person = entry.role ? qaPeople[entry.role] : null;
  return {
    ...entry.extra(world),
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

describe("F2 QA fixtures match what the Convex functions return", () => {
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

  it("records a visible owner with rentals and a traveler the owner may see", async () => {
    const owner = await live(entries[0]);
    expect(owner.results["users:getPublicProfile"]).toMatchObject({
      name: qaPeople.landlord.name,
    });
    expect(
      (owner.results["publicOwnerListings:list"] as { page: unknown[] }).page
        .length,
    ).toBeGreaterThan(0);
    const traveler = await live(entries[1]);
    expect(traveler.results["reviews:travelerProfile"]).toMatchObject({
      // Travelers are shown by first name only.
      name: qaPeople.tenant.name.split(" ")[0],
    });
  });
});
