import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { seedPublishedFixtures } from "./helpers/publication";
import { DAY } from "../lib/stays";
import {
  buildIcs,
  exportTokenFromPath,
  hashExportToken,
  newExportToken,
} from "../lib/calendar-export";

const modules = import.meta.glob("../convex/**/*.ts"),
  clock = Date.UTC(2026, 9, 24, 15),
  start = Date.UTC(2026, 10, 1),
  page = { cursor: null, numItems: 12 };
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(clock);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (authUserId: string, role: "tenant" | "landlord", name: string) =>
      ctx.db.insert("users", {
        authUserId,
        name,
        email: `${authUserId}@example.test`,
        role,
        createdAt: clock,
      });
    const owner = await user("owner", "landlord", "Maya Chen"),
      stranger = await user("stranger", "landlord", "Other Owner"),
      tenant = await user("tenant", "tenant", "Jordan Lee");
    const listing = (title: string, landlordId = owner, createdAt = clock) =>
      ctx.db.insert("listings", {
        landlordId,
        title,
        description: "Synthetic only",
        city: "Austin",
        state: "TX",
        zip: "78704",
        address: "PRIVATE TEST STREET",
        price: 2400,
        bedrooms: 1,
        bathrooms: 1,
        propertyType: "Apartment",
        amenities: [],
        photos: [],
        petFriendly: false,
        utilitiesIncluded: true,
        parkingIncluded: true,
        availableFrom: start,
        minStay: 1,
        status: "active",
        createdAt,
        views: 0,
      });
    const loft = await listing("Sunlit loft", owner, clock),
      cottage = await listing("Garden cottage", owner, clock + 1),
      theirs = await listing("Someone else's place", stranger);
    return { owner, stranger, tenant, loft, cottage, theirs };
  });
  await seedPublishedFixtures(t);
  return {
    t,
    ids,
    owner: t.withIdentity({ subject: "owner" }),
    stranger: t.withIdentity({ subject: "stranger" }),
    tenant: t.withIdentity({ subject: "tenant" }),
  };
}

describe("multi-listing host calendar", () => {
  it("returns each rental's stays, blocks and open requests in the window", async () => {
    const f = await fixture();
    const request = await f.tenant.mutation(api.inquiries.create, {
      listingId: f.ids.loft,
      moveIn: start,
      moveOut: start + 30 * DAY,
      occupants: 1,
      pets: false,
      message: "Work contract",
    });
    await f.owner.mutation(api.inquiries.respond, { id: request, decision: "accepted" });
    await f.tenant.mutation(api.inquiries.create, {
      listingId: f.ids.cottage,
      moveIn: start + 10 * DAY,
      moveOut: start + 40 * DAY,
      occupants: 1,
      pets: false,
      message: "Visiting family",
    });
    await f.owner.mutation(api.availability.addBlock, {
      listingId: f.ids.cottage,
      startDate: start + 50 * DAY,
      endDate: start + 55 * DAY,
      type: "unavailable",
      title: "Painting",
    });
    // Outside the window: ignored.
    await f.owner.mutation(api.availability.addBlock, {
      listingId: f.ids.cottage,
      startDate: start + 200 * DAY,
      endDate: start + 210 * DAY,
      type: "unavailable",
    });
    const result = await f.owner.query(api.availability.forOwner, {
      start,
      days: 92,
      paginationOpts: page,
    });
    expect(result.page.map((row) => row.title)).toEqual(["Garden cottage", "Sunlit loft"]);
    const [cottage, loft] = result.page;
    expect(loft.blocks).toEqual([
      expect.objectContaining({
        source: "booking",
        label: "Jordan",
        inquiryId: request,
        startDate: start,
        endDate: start + 30 * DAY,
      }),
    ]);
    expect(cottage.blocks).toEqual([
      expect.objectContaining({ source: "manual", label: "Painting" }),
    ]);
    expect(cottage.holds).toEqual([
      expect.objectContaining({ status: "pending", guestName: "Jordan" }),
    ]);
    expect(JSON.stringify(result)).not.toContain("PRIVATE TEST STREET");
  });

  it("bounds the window and refuses non-owners", async () => {
    const f = await fixture();
    await expect(
      f.owner.query(api.availability.forOwner, { start, days: 93, paginationOpts: page }),
    ).rejects.toThrow("92 days");
    await expect(
      f.owner.query(api.availability.forOwner, { start: start + 1, days: 30, paginationOpts: page }),
    ).rejects.toThrow("92 days");
    await expect(
      f.tenant.query(api.availability.forOwner, { start, days: 30, paginationOpts: page }),
    ).rejects.toThrow("property owners");
    const theirs = await f.stranger.query(api.availability.forOwner, {
      start,
      days: 30,
      paginationOpts: page,
    });
    expect(theirs.page.map((row) => row.title)).toEqual(["Someone else's place"]);
  });
});

describe("iCal export", () => {
  it("serves booked and blocked dates for the current token only", async () => {
    const f = await fixture();
    await f.owner.mutation(api.availability.addBlock, {
      listingId: f.ids.loft,
      startDate: start,
      endDate: start + 30 * DAY,
      type: "booked",
      title: "Jordan's private note",
    });
    const feed = await f.t.run((ctx) =>
      ctx.db.insert("calendarFeeds", {
        listingId: f.ids.loft,
        landlordId: f.ids.owner,
        provider: "airbnb",
        url: "https://www.airbnb.com/calendar/ical/1.ics",
        status: "synced",
        generation: 1,
        createdAt: clock,
        lastAttemptAt: clock,
        nextSyncAt: clock + DAY,
      }),
    );
    await f.t.run((ctx) =>
      ctx.db.insert("availabilityBlocks", {
        listingId: f.ids.loft,
        startDate: start + 40 * DAY,
        endDate: start + 45 * DAY,
        type: "unavailable",
        calendarFeedId: feed,
        createdAt: clock,
      }),
    );
    expect(await f.owner.query(api.calendarFeeds.exportStatus, { listingId: f.ids.loft })).toBeNull();
    const { token, path } = await f.owner.action(api.calendarFeeds.createExport, {
      listingId: f.ids.loft,
    });
    expect(path).toBe(`/ical/${token}.ics`);
    const stored = await f.t.run((ctx) => ctx.db.query("calendarExports").collect());
    expect(stored).toHaveLength(1);
    expect(stored[0].tokenHash).toBe(await hashExportToken(token));
    expect(JSON.stringify(stored)).not.toContain(token);

    const response = await f.t.fetch(path, { method: "GET" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
    const body = await response.text();
    expect(body).toContain("BEGIN:VCALENDAR");
    expect(body).toContain("DTSTART;VALUE=DATE:20261101");
    expect(body).toContain("DTEND;VALUE=DATE:20261201");
    expect(body).toContain("SUMMARY:Reserved");
    // No private notes and no imported Airbnb dates echoed back.
    expect(body).not.toContain("Jordan");
    expect(body).not.toContain("20261211");
    expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(1);

    const wrong = newExportToken();
    expect((await f.t.fetch(`/ical/${wrong}.ics`, { method: "GET" })).status).toBe(404);
    expect((await f.t.fetch("/ical/not-a-token.ics", { method: "GET" })).status).toBe(404);

    const rotated = await f.owner.action(api.calendarFeeds.createExport, {
      listingId: f.ids.loft,
    });
    expect((await f.t.fetch(path, { method: "GET" })).status).toBe(404);
    expect((await f.t.fetch(rotated.path, { method: "GET" })).status).toBe(200);
    expect(
      await f.owner.query(api.calendarFeeds.exportStatus, { listingId: f.ids.loft }),
    ).toMatchObject({ rotatedAt: expect.any(Number) });

    await f.owner.mutation(api.calendarFeeds.revokeExport, { listingId: f.ids.loft });
    expect((await f.t.fetch(rotated.path, { method: "GET" })).status).toBe(404);
  });

  it("lets only the owner manage the export link", async () => {
    const f = await fixture();
    await expect(
      f.stranger.action(api.calendarFeeds.createExport, { listingId: f.ids.loft }),
    ).rejects.toThrow("Not authorized");
    await expect(
      f.tenant.query(api.calendarFeeds.exportStatus, { listingId: f.ids.loft }),
    ).rejects.toThrow("Not authorized");
    await expect(
      f.stranger.mutation(api.calendarFeeds.revokeExport, { listingId: f.ids.loft }),
    ).rejects.toThrow("Not authorized");
  });

  it("builds valid tokens and RFC 5545 text", () => {
    const token = newExportToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(exportTokenFromPath(`/ical/${token}.ics`)).toBe(token);
    expect(exportTokenFromPath(`/ical/${token}`)).toBeNull();
    expect(exportTokenFromPath(`/ical/../${token}.ics`)).toBeNull();
    const ics = buildIcs({
      calendarName: "Loft; with, commas",
      events: [{ id: "a", startDate: start, endDate: start + DAY, kind: "blocked" }],
      now: clock,
    });
    expect(ics).toContain("X-WR-CALNAME:Loft\\; with\\, commas");
    expect(ics).toContain("SUMMARY:Not available");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.split("\r\n").every((line) => line.length <= 75)).toBe(true);
  });

  it("folds non-ASCII titles by octets without splitting a character", () => {
    const title = "Café près du lac 🏡 ".repeat(8);
    const ics = buildIcs({ calendarName: title, events: [], now: clock });
    const lines = ics.split("\r\n").filter(Boolean);
    const bytes = new TextEncoder();
    expect(lines.every((line) => bytes.encode(line).length <= 75)).toBe(true);
    // No lone surrogate halves, and unfolding restores the exact name.
    expect(lines.join("\n")).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain(`X-WR-CALNAME:${Array.from(title).slice(0, 120).join("")}`);
  });
});
