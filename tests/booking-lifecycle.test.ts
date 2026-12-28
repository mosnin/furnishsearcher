import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { seedPublishedFixtures } from "./helpers/publication";
import { DAY, OFFER_TTL, REQUEST_TTL } from "../lib/stays";
const INQUIRIES_PER_DAY = 10;
import { bookingEmail } from "../lib/booking-email";

const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));
const modules = import.meta.glob("../convex/**/*.ts"),
  clock = Date.UTC(2026, 9, 24, 15),
  start = Date.UTC(2026, 10, 1),
  end = start + 60 * DAY;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(clock);
  vi.stubEnv("RESEND_API_KEY", "");
  sendEmail.mockReset();
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function fixture() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const user = (authUserId: string, role: "tenant" | "landlord", name = authUserId) =>
      ctx.db.insert("users", {
        authUserId,
        name,
        email: `${authUserId}@example.test`,
        role,
        createdAt: clock,
      });
    const owner = await user("owner", "landlord", "Maya Chen"),
      tenant = await user("tenant", "tenant", "Jordan Lee"),
      other = await user("other", "tenant", "Sam Rivera");
    const listing = await ctx.db.insert("listings", {
      landlordId: owner,
      title: "Sunlit loft",
      description: "Synthetic only",
      city: "Austin",
      state: "TX",
      zip: "78704",
      address: "1200 PRIVATE TEST STREET, UNIT 4",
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
      createdAt: clock,
      views: 0,
      details: {
        rooms: [],
        fees: [
          { name: "Cleaning", amount: 150, refundable: false, frequency: "once" },
          { name: "Deposit", amount: 1000, refundable: true, frequency: "once" },
        ],
        smoking: "prohibited",
        rules: "",
        facilities: [],
      },
    });
    return { owner, tenant, other, listing };
  });
  await seedPublishedFixtures(t);
  const owner = t.withIdentity({ subject: "owner" }),
    tenant = t.withIdentity({ subject: "tenant" }),
    other = t.withIdentity({ subject: "other" });
  const request = {
    listingId: ids.listing,
    moveIn: start,
    moveOut: start + 30 * DAY,
    occupants: 1,
    pets: false,
    message: "Travel nurse contract",
  };
  // A traveler message opens the conversation the owner offers from.
  const inquiryId = await tenant.mutation(api.inquiries.create, request);
  const conversationId = (await t.run((ctx) => ctx.db.get(inquiryId)))!.conversationId!;
  const offerArgs = {
    conversationId,
    moveIn: start + 30 * DAY,
    moveOut: start + 90 * DAY,
    occupants: 1,
    pets: false,
    monthlyRateCents: 210_000,
    message: "Happy to offer three months at a lower rate.",
  };
  const offer = (extra: Record<string, unknown> = {}) =>
    owner.mutation(api.inquiries.sendOffer, {
      ...offerArgs,
      clientRequestId: crypto.randomUUID(),
      ...extra,
    });
  const notifications = (userId: Id<"users">) =>
    t.run((ctx) =>
      ctx.db
        .query("notifications")
        .withIndex("by_user_read_created", (q) => q.eq("userId", userId))
        .collect(),
    );
  const events = (id: Id<"bookingInquiries">) =>
    t.run((ctx) =>
      ctx.db
        .query("bookingEvents")
        .withIndex("by_inquiry", (q) => q.eq("inquiryId", id))
        .collect(),
    );
  return {
    t,
    ids,
    owner,
    tenant,
    other,
    request,
    inquiryId,
    conversationId,
    offerArgs,
    offer,
    notifications,
    events,
  };
}

describe("special offers", () => {
  it("sends an offer the traveler accepts, which reserves the calendar", async () => {
    const f = await fixture();
    const id = await f.offer();
    const sent = await f.tenant.query(api.bookings.get, { id });
    expect(sent.inquiry).toMatchObject({
      status: "offered",
      origin: "offer",
      offerMonthlyRateCents: 210_000,
      offeredMoveIn: start + 30 * DAY,
    });
    expect(sent.inquiry.expiresAt).toBe(sent.inquiry.createdAt + OFFER_TTL);
    expect(sent.monthlyRateCents).toBe(210_000);
    expect(sent.arrival).toBeNull();
    const tenantNotes = await f.notifications(f.ids.tenant);
    expect(tenantNotes.map((n) => n.title)).toContain("You received a special offer");
    expect((await f.events(id)).map((e) => e.action)).toEqual(["offer_sent"]);

    await expect(
      f.owner.mutation(api.inquiries.respondToOffer, { id, decision: "accepted" }),
    ).rejects.toThrow("cannot change");
    await expect(
      f.other.mutation(api.inquiries.respondToOffer, { id, decision: "accepted" }),
    ).rejects.toThrow("cannot change");
    await f.tenant.mutation(api.inquiries.respondToOffer, { id, decision: "accepted" });
    const accepted = await f.tenant.query(api.bookings.get, { id });
    expect(accepted.inquiry.status).toBe("accepted");
    expect(accepted.inquiry.expiresAt).toBeUndefined();
    expect(accepted.calendarReserved).toBe(true);
    expect((await f.events(id)).map((e) => e.action)).toEqual([
      "offer_sent",
      "offer_accepted",
    ]);
    expect((await f.notifications(f.ids.owner)).map((n) => n.title)).toContain(
      "Your special offer was accepted",
    );
    await expect(
      f.tenant.mutation(api.inquiries.respondToOffer, { id, decision: "declined" }),
    ).rejects.toThrow("already been answered");
  });

  it("lets the traveler decline and the owner withdraw", async () => {
    const f = await fixture();
    const declined = await f.offer();
    await f.tenant.mutation(api.inquiries.respondToOffer, {
      id: declined,
      decision: "declined",
    });
    expect((await f.tenant.query(api.bookings.get, { id: declined })).inquiry.status).toBe(
      "declined",
    );
    const withdrawn = await f.offer();
    await expect(
      f.tenant.mutation(api.inquiries.respondToOffer, { id: withdrawn, decision: "withdrawn" }),
    ).rejects.toThrow("cannot change");
    await f.owner.mutation(api.inquiries.respondToOffer, {
      id: withdrawn,
      decision: "withdrawn",
    });
    expect((await f.owner.query(api.bookings.get, { id: withdrawn })).inquiry.status).toBe(
      "withdrawn",
    );
    const calendar = await f.t.run((ctx) =>
      ctx.db
        .query("availabilityBlocks")
        .withIndex("by_listing", (q) => q.eq("listingId", f.ids.listing))
        .collect(),
    );
    expect(calendar).toEqual([]);
  });

  it("validates who may offer, the rate, dates and duplicates, and replays by reference", async () => {
    const f = await fixture();
    await expect(
      f.tenant.mutation(api.inquiries.sendOffer, {
        ...f.offerArgs,
        clientRequestId: crypto.randomUUID(),
      }),
    ).rejects.toThrow("Only the owner");
    await expect(f.offer({ monthlyRateCents: 50 })).rejects.toThrow("monthly rate");
    await expect(
      f.offer({ moveIn: start - 30 * DAY, moveOut: start }),
    ).rejects.toThrow("past");
    await expect(f.offer({ moveOut: start + 50 * DAY })).rejects.toThrow("30 days");
    await expect(f.offer({ pets: true })).rejects.toThrow("pets");
    const reference = crypto.randomUUID();
    const id = await f.offer({ clientRequestId: reference });
    expect(await f.offer({ clientRequestId: reference })).toBe(id);
    await expect(
      f.offer({ clientRequestId: reference, monthlyRateCents: 220_000 }),
    ).rejects.toThrow("already used");
    await expect(f.offer()).rejects.toThrow("current offer");
    // Booked dates cannot be offered.
    await f.t.run((ctx) =>
      ctx.db.insert("availabilityBlocks", {
        listingId: f.ids.listing,
        startDate: start + 100 * DAY,
        endDate: start + 140 * DAY,
        type: "booked",
        createdAt: clock,
      }),
    );
    await f.owner.mutation(api.inquiries.respondToOffer, { id, decision: "withdrawn" });
    await expect(
      f.offer({ moveIn: start + 110 * DAY, moveOut: start + 150 * DAY }),
    ).rejects.toThrow("not available");
  });

  it("answers an open request with an offer, closing the request without a decline email", async () => {
    const f = await fixture();
    const id = await f.offer({ replacesInquiryId: f.inquiryId });
    const request = await f.owner.query(api.bookings.get, { id: f.inquiryId });
    expect(request.inquiry.status).toBe("declined");
    const decline = (await f.events(f.inquiryId)).find((e) => e.action === "declined")!;
    expect(decline.emailStatus).toBe("suppressed");
    expect(
      (await f.notifications(f.ids.tenant)).filter((n) => n.kind === "booking_declined"),
    ).toEqual([]);
    expect((await f.tenant.query(api.bookings.get, { id })).inquiry.status).toBe("offered");
    await expect(
      f.offer({ replacesInquiryId: f.inquiryId }),
    ).rejects.toThrow();
  });
});

describe("offers in the thread and the traveler dashboard", () => {
  it("shows the offer in the conversation side panel and as the traveler's first task", async () => {
    const f = await fixture();
    const id = await f.offer();
    const thread = await f.owner.query(api.threadContext.inquiries, {
      conversationId: f.conversationId,
      paginationOpts: { cursor: null, numItems: 10 },
    });
    expect(thread.page[0]).toMatchObject({
      id,
      status: "offered",
      origin: "offer",
      offerMonthlyRateCents: 210_000,
    });
    const tasks = await f.tenant.query(api.travelerDashboard.account, {});
    expect(tasks.tasks[0]).toMatchObject({
      title: "Answer your special offer",
      href: `/dashboard/inquiries/${id}`,
    });
    vi.setSystemTime(clock + OFFER_TTL + 1);
    const later = await f.tenant.query(api.travelerDashboard.account, {});
    expect(later.tasks.map((task) => task.title)).not.toContain("Answer your special offer");
  });
});

describe("expiry", () => {
  it("moves a pending request to expired by the cron, notifying both sides", async () => {
    const f = await fixture();
    const created = (await f.owner.query(api.bookings.get, { id: f.inquiryId })).inquiry;
    expect(created.expiresAt).toBe(created.createdAt + REQUEST_TTL);
    expect(await f.t.mutation(internal.inquiries.expireStale, {})).toBe(0);
    vi.setSystemTime(created.expiresAt! - 1);
    expect(await f.t.mutation(internal.inquiries.expireStale, {})).toBe(0);
    vi.setSystemTime(created.expiresAt!);
    // Past the answer-by time the request cannot be accepted, even before the cron runs.
    await expect(
      f.owner.mutation(api.inquiries.respond, { id: f.inquiryId, decision: "accepted" }),
    ).rejects.toThrow("expired");
    expect(await f.t.mutation(internal.inquiries.expireStale, {})).toBe(1);
    const row = await f.tenant.query(api.bookings.get, { id: f.inquiryId });
    expect(row.inquiry.status).toBe("expired");
    const expired = (await f.events(f.inquiryId)).find((e) => e.action === "expired")!;
    expect(expired.recipientId).toBe(f.ids.tenant);
    expect((await f.notifications(f.ids.tenant)).map((n) => n.title)).toContain(
      "Your stay request expired",
    );
    expect((await f.notifications(f.ids.owner)).map((n) => n.title)).toContain(
      "You missed a stay request",
    );
    expect(await f.t.mutation(internal.inquiries.expireStale, {})).toBe(0);
  });

  it("counts an expired, unanswered request as a response miss", async () => {
    const f = await fixture();
    vi.setSystemTime(clock + REQUEST_TTL + 1);
    expect(await f.t.mutation(internal.inquiries.expireStale, {})).toBe(1);
    // Measure the thread the request opened (the tracker reads conversations).
    await f.t.mutation(internal.responsiveness.backfill, {});
    const stats = await f.owner.query(api.responsiveness.report, {
      listingId: f.ids.listing,
    });
    expect(stats).toMatchObject({ received: 1, replied: 0, onTime: 0, percent: 0 });
  });

  it("expires an unanswered offer and refuses a late acceptance", async () => {
    const f = await fixture();
    const id = await f.offer();
    vi.setSystemTime(clock + OFFER_TTL + 1);
    await expect(
      f.tenant.mutation(api.inquiries.respondToOffer, { id, decision: "accepted" }),
    ).rejects.toThrow("expired");
    await f.t.mutation(internal.inquiries.expireStale, {});
    expect((await f.tenant.query(api.bookings.get, { id })).inquiry.status).toBe("expired");
    const event = (await f.events(id)).find((e) => e.action === "expired")!;
    expect(event.recipientId).toBe(f.ids.owner);
  });

  it("ends the answer window on move-in day when that comes first", async () => {
    const f = await fixture();
    vi.setSystemTime(start - DAY / 2);
    const id = await f.other.mutation(api.inquiries.create, f.request);
    const row = await f.other.query(api.bookings.get, { id });
    expect(row.inquiry.expiresAt).toBe(start + DAY);
  });

  it("leaves legacy requests alone until the backfill gives them a full window", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { expiresAt: undefined }));
    vi.setSystemTime(clock + 10 * DAY - 2 * DAY);
    expect(await f.t.mutation(internal.inquiries.expireStale, {})).toBe(0);
    expect(await f.t.mutation(internal.inquiries.backfillExpiry, { cursor: null })).toEqual({
      updated: 1,
      isDone: true,
    });
    // Move-in (Nov 1) is closer than the full window, so it bounds the answer-by time.
    expect(
      (await f.owner.query(api.bookings.get, { id: f.inquiryId })).inquiry.expiresAt,
    ).toBe(start + DAY);
  });
});

describe("arrival details and stay policy", () => {
  it("hides the exact address and check-in instructions until the stay is confirmed", async () => {
    const f = await fixture();
    await f.owner.mutation(api.bookings.setStayPolicy, {
      listingId: f.ids.listing,
      checkInInstructions: "  Lockbox 4417 by the side gate.  ",
      cancellationPolicy: "moderate",
    });
    const before = await f.tenant.query(api.bookings.get, { id: f.inquiryId });
    expect(before.arrival).toBeNull();
    expect(JSON.stringify(before)).not.toContain("PRIVATE TEST STREET");
    expect(JSON.stringify(before)).not.toContain("Lockbox");
    expect(before.cancellationPolicy).toBe("moderate");
    expect((await f.owner.query(api.bookings.get, { id: f.inquiryId })).arrival).toMatchObject({
      address: "1200 PRIVATE TEST STREET, UNIT 4",
    });
    await f.owner.mutation(api.inquiries.respond, { id: f.inquiryId, decision: "accepted" });
    const after = await f.tenant.query(api.bookings.get, { id: f.inquiryId });
    expect(after.arrival).toEqual({
      address: "1200 PRIVATE TEST STREET, UNIT 4",
      city: "Austin",
      state: "TX",
      zip: "78704",
      checkInInstructions: "Lockbox 4417 by the side gate.",
    });
    expect(after.phase).toBe("upcoming");
    expect((await f.notifications(f.ids.tenant)).map((n) => n.title)).toContain(
      "Your stay is confirmed",
    );
    // A different traveler never reads this booking.
    await expect(f.other.query(api.bookings.get, { id: f.inquiryId })).rejects.toThrow(
      "private",
    );
  });

  it("saves the stay policy for the owner only, without sending the listing to review", async () => {
    const f = await fixture();
    const before = await f.t.run((ctx) => ctx.db.get(f.ids.listing));
    await expect(
      f.tenant.mutation(api.bookings.setStayPolicy, {
        listingId: f.ids.listing,
        checkInInstructions: "x",
        cancellationPolicy: null,
      }),
    ).rejects.toThrow("owner");
    await expect(
      f.owner.mutation(api.bookings.setStayPolicy, {
        listingId: f.ids.listing,
        checkInInstructions: "x".repeat(2001),
        cancellationPolicy: null,
      }),
    ).rejects.toThrow("2,000");
    await f.owner.mutation(api.bookings.setStayPolicy, {
      listingId: f.ids.listing,
      checkInInstructions: "Door code 2280",
      cancellationPolicy: "strict",
    });
    const after = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    expect(after.status).toBe(before!.status);
    expect(after.revision).toBe(before!.revision);
    expect(after.approvalStatus).toBe(before!.approvalStatus);
    expect(after.details?.fees).toEqual(before!.details?.fees);
    expect(await f.owner.query(api.bookings.stayPolicy, { listingId: f.ids.listing })).toEqual({
      checkInInstructions: "Door code 2280",
      cancellationPolicy: "strict",
    });
    await f.owner.mutation(api.bookings.setStayPolicy, {
      listingId: f.ids.listing,
      checkInInstructions: "   ",
      cancellationPolicy: null,
    });
    const cleared = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    expect(cleared.details).not.toHaveProperty("checkInInstructions");
    expect(cleared.details).not.toHaveProperty("cancellationPolicy");
  });

  it("keeps the stay policy when the listing editor saves its details", async () => {
    const f = await fixture();
    // The seeded row stores amenities the editor would derive differently, so
    // save once to settle the derived fields before measuring.
    const seeded = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    await f.owner.mutation(api.listings.update, { id: f.ids.listing, details: seeded.details! });
    await f.owner.mutation(api.bookings.setStayPolicy, {
      listingId: f.ids.listing,
      checkInInstructions: "Door code 2280",
      cancellationPolicy: "strict",
    });
    const before = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    // The editor sends details without the policy fields it does not own.
    const { checkInInstructions, cancellationPolicy, ...editorDetails } = before.details!;
    expect([checkInInstructions, cancellationPolicy]).toEqual(["Door code 2280", "strict"]);
    await f.owner.mutation(api.listings.update, {
      id: f.ids.listing,
      details: editorDetails,
    });
    const after = (await f.t.run((ctx) => ctx.db.get(f.ids.listing)))!;
    expect(after.details).toMatchObject({
      checkInInstructions: "Door code 2280",
      cancellationPolicy: "strict",
    });
    // An unchanged save is not a content change, so no re-review.
    expect(after.revision).toBe(before.revision);
    expect(after.approvalStatus).toBe(before.approvalStatus);
  });
});

describe("rate limit", () => {
  it("rejects the 11th stay request in a day and allows it the next day", async () => {
    const f = await fixture();
    // The fixture already sent one request.
    for (let k = 1; k < INQUIRIES_PER_DAY; k++)
      await f.tenant.mutation(api.inquiries.create, {
        ...f.request,
        moveIn: start + k * DAY,
        moveOut: start + (k + 30) * DAY,
      });
    const eleventh = { ...f.request, moveIn: start + 20 * DAY, moveOut: end };
    await expect(f.tenant.mutation(api.inquiries.create, eleventh)).rejects.toThrow(
      "up to 10 stay requests a day",
    );
    // Another traveler has their own allowance.
    await f.other.mutation(api.inquiries.create, eleventh);
    vi.setSystemTime(clock + DAY);
    await f.tenant.mutation(api.inquiries.create, eleventh);
  });

  it("does not count an idempotent replay or a rejected request", async () => {
    const f = await fixture();
    const reference = crypto.randomUUID();
    const replay = { ...f.request, moveIn: start + DAY, moveOut: start + 31 * DAY, clientRequestId: reference };
    await f.tenant.mutation(api.inquiries.create, replay);
    for (let k = 0; k < 5; k++) await f.tenant.mutation(api.inquiries.create, replay);
    for (let k = 0; k < 5; k++)
      await expect(
        f.tenant.mutation(api.inquiries.create, { ...f.request, pets: true }),
      ).rejects.toThrow("pets");
    const row = await f.t.run((ctx) =>
      ctx.db
        .query("rateLimits")
        .withIndex("by_key", (q) => q.eq("key", `inquiry:${f.ids.tenant}`))
        .unique(),
    );
    expect(row?.count).toBe(2);
  });
});

describe("notifications and email", () => {
  it("notifies the recipient of every booking event, one unread row per booking", async () => {
    const f = await fixture();
    const ownerNotes = await f.notifications(f.ids.owner);
    expect(ownerNotes).toHaveLength(1);
    expect(ownerNotes[0]).toMatchObject({
      kind: "booking_inquiry_created",
      title: "New stay request",
      href: `/dashboard/inquiries/${f.inquiryId}`,
      groupKey: `booking:${f.inquiryId}`,
    });
    await f.tenant.mutation(api.inquiries.respond, { id: f.inquiryId, decision: "withdrawn" });
    const refreshed = await f.notifications(f.ids.owner);
    expect(refreshed).toHaveLength(1);
    expect(refreshed[0].title).toBe("A stay request was withdrawn");
  });

  it("emails a specific template per event and never includes the address", async () => {
    const f = await fixture();
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "qa@example.test");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test");
    sendEmail.mockResolvedValue({ data: { id: "synthetic-email" } });
    const id = await f.offer();
    const event = (await f.events(id))[0];
    await f.t.action(internal.bookingEmails.deliver, { id: event._id });
    const [message] = sendEmail.mock.calls.at(-1)!;
    expect(message.to).toBe("tenant@example.test");
    expect(message.subject).toBe("You received a special offer · Getaway");
    expect(message.text).toContain("$2,100 a month");
    expect(message.text).toContain(`https://app.example.test/dashboard/inquiries/${id}`);
    expect(message.text).not.toContain("PRIVATE TEST STREET");
  });

  it("writes readable templates for each lifecycle email", () => {
    const base = {
      listingTitle: "Sunlit loft",
      moveIn: start,
      moveOut: start + 30 * DAY,
      reason: "Agreed",
      recipientIsOwner: false,
      url: "https://app.example.test/dashboard/inquiries/x",
    };
    expect(bookingEmail({ ...base, action: "confirmed" }).text).toContain(
      "exact address and the owner’s check-in instructions",
    );
    expect(bookingEmail({ ...base, action: "expired" }).subject).toBe(
      "Your stay request expired · Getaway",
    );
    expect(bookingEmail({ ...base, action: "expired", origin: "offer" }).text).toContain(
      "send a new offer",
    );
    for (const action of ["declined", "withdrawn", "dates_changed", "cancelled"] as const)
      expect(bookingEmail({ ...base, action }).text).toContain("Sunlit loft");
  });
});
