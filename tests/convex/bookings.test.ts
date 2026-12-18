import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { makeT, asUser } from "./setup";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2027, 0, 5, 15, 0, 0);
const today = Math.floor(NOW / DAY) * DAY;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

async function setup() {
  const t = makeT();
  const host = await asUser(t, { clerkId: "host", role: "landlord" });
  const guest = await asUser(t, { clerkId: "guest", role: "tenant" });
  const other = await asUser(t, { clerkId: "other", role: "tenant" });
  const listingId = await t.run((ctx) =>
    ctx.db.insert("listings", {
      landlordId: host.id,
      title: "Rustic cabin",
      description: "Cozy",
      city: "Flagstaff",
      state: "AZ",
      zip: "86001",
      address: "1 Pine Rd",
      price: 3000,
      bedrooms: 2,
      bathrooms: 1,
      propertyType: "Cabin",
      amenities: [],
      photos: [],
      petFriendly: false,
      utilitiesIncluded: true,
      parkingIncluded: true,
      availableFrom: 0,
      minStay: 1,
      maxGuests: 3,
      cleaningFee: 100,
      checkInInstructions: "Lockbox 1234",
      status: "active",
      createdAt: NOW,
      views: 0,
    })
  );
  return { t, host, guest, other, listingId };
}

const stay = (startDays: number, nights: number) => ({
  checkIn: today + startDays * DAY,
  checkOut: today + (startDays + nights) * DAY,
});

async function requestBooking(s: Awaited<ReturnType<typeof setup>>, startDays = 10, nights = 60, who = s.guest) {
  return await who.client.mutation(api.bookings.request, {
    listingId: s.listingId,
    ...stay(startDays, nights),
    guests: 2,
    pets: false,
    message: "Hi! Travel nurse, quiet and tidy.",
  });
}

async function systemMessages(t: ReturnType<typeof makeT>) {
  return await t.run(async (ctx) =>
    (await ctx.db.query("messages").collect()).filter((m) => m.kind === "system")
  );
}

describe("booking state machine", () => {
  test("request -> accept -> confirm blocks dates and posts system messages", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s);

    let b = await s.guest.client.query(api.bookings.getById, { bookingId });
    expect(b?.status).toBe("requested");
    expect(b?.totalEstimate).toBe(Math.round(3000 * 2) + 100);
    expect(b?.address).toBeNull();
    expect(b?.checkInInstructions).toBeNull();
    expect(b?.actions).toEqual(["withdraw"]);
    const hostView = await s.host.client.query(api.bookings.getById, { bookingId });
    expect(hostView?.actions).toEqual(["accept", "decline"]);
    expect(await s.other.client.query(api.bookings.getById, { bookingId })).toBeNull();
    expect(await s.host.client.query(api.bookings.hostPendingCount, {})).toBe(1);

    await s.host.client.mutation(api.bookings.accept, { bookingId, note: "Welcome!" });
    b = await s.guest.client.query(api.bookings.getById, { bookingId });
    expect(b?.status).toBe("accepted");
    expect(b?.actions).toContain("confirm");

    await s.guest.client.mutation(api.bookings.confirm, { bookingId });
    b = await s.guest.client.query(api.bookings.getById, { bookingId });
    expect(b?.status).toBe("confirmed");
    expect(b?.address?.address).toBe("1 Pine Rd");
    expect(b?.checkInInstructions).toBe("Lockbox 1234");

    const blocks = await s.t.run((ctx) =>
      ctx.db.query("availabilityBlocks").withIndex("by_booking", (q) => q.eq("bookingId", bookingId)).collect()
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0].type).toBe("booked");
    expect(blocks[0].startDate).toBe(stay(10, 60).checkIn);

    const sys = await systemMessages(s.t);
    expect(sys.length).toBe(3);
    expect(sys.every((m) => m.bookingId === bookingId)).toBe(true);

    const ranges = await s.other.client.query(api.bookings.bookedRanges, { listingId: s.listingId });
    expect(ranges).toEqual([{ start: stay(10, 60).checkIn, end: stay(10, 60).checkOut, type: "booked" }]);

    const trips = await s.guest.client.query(api.bookings.myTrips, { group: "upcoming" });
    expect(trips.map((x) => x._id)).toEqual([bookingId]);
    const hostRes = await s.host.client.query(api.bookings.hostReservations, { group: "upcoming" });
    expect(hostRes).toHaveLength(1);
    expect(JSON.stringify(hostRes)).not.toContain("@test.dev");

    const host = await s.t.run((ctx) => ctx.db.get(s.host.id));
    expect(host?.responseRate).toBe(1);
    expect(host?.responseTimeHours).toBe(0);

    const hostNotes = await s.t.run((ctx) =>
      ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", s.host.id)).collect()
    );
    expect(hostNotes.map((n) => n.type)).toEqual(expect.arrayContaining(["booking_requested", "booking_confirmed"]));
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test("overlapping request is rejected once dates are confirmed", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s);
    await s.host.client.mutation(api.bookings.accept, { bookingId });
    await s.guest.client.mutation(api.bookings.confirm, { bookingId });
    await expect(requestBooking(s, 30, 40, s.other)).rejects.toThrow(/already booked/);
    // Non-overlapping stay right after checkout is fine.
    await expect(requestBooking(s, 70, 31, s.other)).resolves.toBeTruthy();
  });

  test("validation: own listing, past dates, min stay, guests, pets", async () => {
    const s = await setup();
    const base = { listingId: s.listingId, guests: 1, pets: false, message: "hello" };
    await expect(s.host.client.mutation(api.bookings.request, { ...base, ...stay(10, 60) })).rejects.toThrow(/own listing/);
    await expect(s.guest.client.mutation(api.bookings.request, { ...base, ...stay(-1, 60) })).rejects.toThrow(/past/);
    await expect(s.guest.client.mutation(api.bookings.request, { ...base, ...stay(10, 10) })).rejects.toThrow(/Minimum stay/);
    await expect(s.guest.client.mutation(api.bookings.request, { ...base, ...stay(10, 60), guests: 5 })).rejects.toThrow(/up to 3/);
    await expect(s.guest.client.mutation(api.bookings.request, { ...base, ...stay(10, 60), pets: true })).rejects.toThrow(/pets/);
    await expect(
      s.guest.client.mutation(api.bookings.request, { ...base, checkIn: today + 10 * DAY + 5, checkOut: today + 70 * DAY })
    ).rejects.toThrow(/UTC midnight/);
    await expect(s.guest.client.mutation(api.bookings.request, { ...base, ...stay(10, 60), message: "   " })).rejects.toThrow(/empty/);
  });

  test("only the host can accept; the guest cannot accept their own request", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s);
    await expect(s.other.client.mutation(api.bookings.accept, { bookingId })).rejects.toThrow(/Only the host/);
    await expect(s.guest.client.mutation(api.bookings.accept, { bookingId })).rejects.toThrow(/Only the host/);
    await expect(s.host.client.mutation(api.bookings.confirm, { bookingId })).rejects.toThrow(/Only the guest/);
    await expect(s.other.client.mutation(api.bookings.cancel, { bookingId, reason: "x" })).rejects.toThrow(/not found/);
  });

  test("expire cron moves stale requests to expired and dings response rate", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s);
    vi.setSystemTime(NOW + 49 * 60 * 60 * 1000);
    await expect(s.host.client.mutation(api.bookings.accept, { bookingId })).rejects.toThrow(/expired/);
    const res = await s.t.mutation(internal.bookings.expireStale, {});
    expect(res.expired).toBe(1);
    const b = await s.t.run((ctx) => ctx.db.get(bookingId));
    expect(b?.status).toBe("expired");
    const host = await s.t.run((ctx) => ctx.db.get(s.host.id));
    expect(host?.responseRate).toBe(0);
    expect((await s.t.mutation(internal.bookings.expireStale, {})).expired).toBe(0);
  });

  test("cancel removes the booked block and records cancelledBy", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s);
    await s.host.client.mutation(api.bookings.accept, { bookingId });
    await s.guest.client.mutation(api.bookings.confirm, { bookingId });
    await expect(s.guest.client.mutation(api.bookings.cancel, { bookingId, reason: "  " })).rejects.toThrow(/empty/);
    await s.host.client.mutation(api.bookings.cancel, { bookingId, reason: "Pipe burst" });
    const b = await s.t.run((ctx) => ctx.db.get(bookingId));
    expect(b?.status).toBe("cancelled");
    expect(b?.cancelledBy).toBe("host");
    const blocks = await s.t.run((ctx) => ctx.db.query("availabilityBlocks").collect());
    expect(blocks).toHaveLength(0);
    await expect(requestBooking(s, 10, 60, s.other)).resolves.toBeTruthy();
  });

  test("host special offer can be confirmed by the conversation's guest", async () => {
    const s = await setup();
    const { conversationId } = await s.guest.client.mutation(api.messages.startConversation, {
      listingId: s.listingId,
      content: "Is March free?",
    });
    await expect(
      s.guest.client.mutation(api.bookings.sendOffer, {
        conversationId,
        listingId: s.listingId,
        ...stay(20, 45),
        monthlyRate: 2500,
        message: "Deal",
      })
    ).rejects.toThrow(/Conversation not found/);
    const bookingId = await s.host.client.mutation(api.bookings.sendOffer, {
      conversationId,
      listingId: s.listingId,
      ...stay(20, 45),
      monthlyRate: 2500,
      message: "Happy to do 2500 for you",
    });
    await expect(s.other.client.mutation(api.bookings.confirm, { bookingId })).rejects.toThrow(/Only the guest/);
    await s.guest.client.mutation(api.bookings.confirm, { bookingId });
    const b = await s.t.run((ctx) => ctx.db.get(bookingId));
    expect(b?.status).toBe("confirmed");
    expect(b?.totalEstimate).toBe(Math.round(2500 * 1.5) + 100);
    const conv = await s.guest.client.query(api.messages.get, { conversationId });
    expect(conv?.activeBooking?.status).toBe("confirmed");
  });

  test("stay lifecycle crons and blind two-way reviews", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s, 1, 31);
    await s.host.client.mutation(api.bookings.accept, { bookingId });
    await s.guest.client.mutation(api.bookings.confirm, { bookingId });

    vi.setSystemTime(today + 2 * DAY);
    expect((await s.t.mutation(internal.bookings.startStays, {})).started).toBe(1);
    expect((await s.t.run((ctx) => ctx.db.get(bookingId)))?.status).toBe("active");

    vi.setSystemTime(today + 33 * DAY);
    expect((await s.t.mutation(internal.bookings.completeStays, {})).completed).toBe(1);
    const done = await s.t.run((ctx) => ctx.db.get(bookingId));
    expect(done?.status).toBe("completed");
    expect(done?.reviewWindowEndsAt).toBe(today + 33 * DAY + 14 * DAY);

    expect(await s.guest.client.query(api.reviews.pendingReviews, {})).toHaveLength(1);
    expect((await s.guest.client.query(api.reviews.canReview, { listingId: s.listingId })).bookingId).toBe(bookingId);
    await expect(
      s.other.client.mutation(api.reviews.create, { bookingId, rating: 5, comment: "fake" })
    ).rejects.toThrow(/not found/);

    await s.guest.client.mutation(api.reviews.create, { bookingId, rating: 4, comment: "Great cabin", cleanliness: 5 });
    await expect(s.guest.client.mutation(api.reviews.create, { bookingId, rating: 4, comment: "again" })).rejects.toThrow(/already/);
    const page = { numItems: 10, cursor: null };
    expect((await s.other.client.query(api.reviews.byListing, { listingId: s.listingId, paginationOpts: page })).page).toHaveLength(0);

    await s.host.client.mutation(api.reviews.reviewGuest, { bookingId, rating: 5, comment: "Ideal guest", wouldHostAgain: true });
    const reviews = await s.other.client.query(api.reviews.byListing, { listingId: s.listingId, paginationOpts: page });
    expect(reviews.page).toHaveLength(1);
    expect(reviews.page[0].reviewer?.name).toBe("guest");
    expect(JSON.stringify(reviews.page)).not.toContain("@test.dev");
    const listing = await s.t.run((ctx) => ctx.db.get(s.listingId));
    expect(listing?.ratingAvg).toBe(4);
    expect(listing?.ratingCount).toBe(1);

    // Guest reputation: visible to a host who got a request from the guest, not to strangers.
    expect(await s.other.client.query(api.reviews.guestReputation, { guestId: s.guest.id })).toBeNull();
    const rep = await s.host.client.query(api.reviews.guestReputation, { guestId: s.guest.id });
    expect(rep?.count).toBe(1);
    expect(rep?.wouldHostAgainRate).toBe(1);

    await s.host.client.mutation(api.reviews.hostRespond, { reviewId: reviews.page[0]._id, text: "Thanks!" });
    await expect(
      s.host.client.mutation(api.reviews.hostRespond, { reviewId: reviews.page[0]._id, text: "again" })
    ).rejects.toThrow(/already responded/);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test("one-sided review publishes after the window closes", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s, 1, 31);
    await s.t.run(async (ctx) => {
      await ctx.db.patch(bookingId, { status: "completed", reviewWindowEndsAt: NOW + 14 * DAY });
    });
    await s.guest.client.mutation(api.reviews.create, { bookingId, rating: 3, comment: "OK" });
    expect((await s.t.mutation(internal.reviews.publishForBooking, { bookingId })).published).toBe(false);
    vi.setSystemTime(NOW + 15 * DAY);
    expect((await s.t.mutation(internal.reviews.publishForBooking, { bookingId })).published).toBe(true);
    const listing = await s.t.run((ctx) => ctx.db.get(s.listingId));
    expect(listing?.ratingCount).toBe(1);
    await expect(s.host.client.mutation(api.reviews.reviewGuest, { bookingId, rating: 5, comment: "late" })).rejects.toThrow(
      /window/
    );
  });
});

describe("review fixes", () => {
  test("confirm and accept are refused once the listing is no longer active", async () => {
    const s = await setup();
    const bookingId = await requestBooking(s);
    await s.t.run((ctx) => ctx.db.patch(s.listingId, { status: "inactive" }));
    await expect(s.host.client.mutation(api.bookings.accept, { bookingId })).rejects.toThrow(/not active/);
    await s.t.run((ctx) => ctx.db.patch(s.listingId, { status: "active" }));
    await s.host.client.mutation(api.bookings.accept, { bookingId });
    await s.t.run((ctx) => ctx.db.patch(s.listingId, { status: "inactive" }));
    await expect(s.guest.client.mutation(api.bookings.confirm, { bookingId })).rejects.toThrow(/no longer available/);
    // bookedRanges is hidden from the public for inactive listings, visible to the owner.
    await s.t.run((ctx) =>
      ctx.db.insert("availabilityBlocks", {
        listingId: s.listingId,
        startDate: stay(100, 10).checkIn,
        endDate: stay(100, 10).checkOut,
        type: "unavailable",
        createdAt: NOW,
      })
    );
    expect(await s.other.client.query(api.bookings.bookedRanges, { listingId: s.listingId })).toEqual([]);
    expect(await s.host.client.query(api.bookings.bookedRanges, { listingId: s.listingId })).toHaveLength(1);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test("markRead is not starved by the caller's own unread outgoing messages", async () => {
    const s = await setup();
    const { conversationId } = await s.guest.client.mutation(api.messages.startConversation, {
      listingId: s.listingId,
      content: "Hello host",
    });
    const conv = (await s.t.run((ctx) => ctx.db.get(conversationId)))!;
    // 250 unread messages from the guest, then one from the host.
    await s.t.run(async (ctx) => {
      for (let i = 0; i < 250; i++) {
        await ctx.db.insert("messages", {
          conversationId: conv.conversationKey!,
          senderId: s.guest.id,
          receiverId: s.host.id,
          listingId: s.listingId,
          content: `m${i}`,
          read: false,
          createdAt: NOW,
          kind: "text",
        });
      }
    });
    await s.host.client.mutation(api.messages.send, { conversationId, content: "Welcome" });
    expect(await s.guest.client.query(api.messages.unreadCount, {})).toBe(1);
    const res = await s.guest.client.mutation(api.messages.markRead, { conversationId });
    expect(res.marked).toBe(1);
    expect(await s.guest.client.query(api.messages.unreadCount, {})).toBe(0);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });
});

describe("messages", () => {
  test("participants only; validation; read flags", async () => {
    const s = await setup();
    await expect(
      s.host.client.mutation(api.messages.startConversation, { listingId: s.listingId, content: "me" })
    ).rejects.toThrow(/own listing/);
    const { conversationId } = await s.guest.client.mutation(api.messages.startConversation, {
      listingId: s.listingId,
      content: "Hello host",
    });
    await expect(s.guest.client.mutation(api.messages.send, { conversationId, content: "   " })).rejects.toThrow(/empty/);
    await expect(s.guest.client.mutation(api.messages.send, { conversationId, content: "x".repeat(4001) })).rejects.toThrow(
      /at most/
    );
    await expect(s.other.client.mutation(api.messages.send, { conversationId, content: "hi" })).rejects.toThrow(/not found/);
    const page = { numItems: 20, cursor: null };
    const peek = await s.other.client.query(api.messages.getMessages, { conversationId, paginationOpts: page });
    expect(peek.page).toHaveLength(0);
    expect(await s.other.client.query(api.messages.get, { conversationId })).toBeNull();

    await s.host.client.mutation(api.messages.send, { conversationId, content: "Welcome" });
    const msgs = await s.guest.client.query(api.messages.getMessages, { conversationId, paginationOpts: page });
    expect(msgs.page.map((m) => m.content)).toEqual(["Welcome", "Hello host"]);

    const inbox = await s.guest.client.query(api.messages.list, {});
    expect(inbox).toHaveLength(1);
    expect(inbox[0].unread).toBe(true);
    expect(inbox[0].otherUser?.name).toBe("host");
    expect(JSON.stringify(inbox)).not.toMatch(/@test\.dev|clerkId|1 Pine Rd/);
    expect(await s.guest.client.query(api.messages.unreadCount, {})).toBe(1);
    await s.guest.client.mutation(api.messages.markRead, { conversationId });
    expect(await s.guest.client.query(api.messages.unreadCount, {})).toBe(0);

    const ids = await s.guest.client.query(api.messages.myConversationIds, {});
    expect(ids.conversationIds).toEqual([conversationId]);
    const byClerk = await s.t.query(internal.messages.myConversationIdsByClerk, { clerkId: "other" });
    expect(byClerk.conversationIds).toEqual([]);

    // Email throttle: second message within 15 minutes creates in-app notification but only one email-bearing one.
    const notes = await s.t.run((ctx) =>
      ctx.db.query("notifications").withIndex("by_user", (q) => q.eq("userId", s.host.id)).collect()
    );
    expect(notes.filter((n) => n.type === "message")).toHaveLength(1);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test("legacy conversation rows are backfilled onto conversationKey", async () => {
    const s = await setup();
    const convId = await s.t.run(async (ctx) => {
      const id = await ctx.db.insert("conversations", {
        listingId: s.listingId,
        tenantId: s.guest.id,
        landlordId: s.host.id,
        lastMessage: "old",
        lastMessageAt: NOW,
        tenantRead: true,
        landlordRead: false,
      });
      const [a, b] = [s.guest.id as string, s.host.id as string].sort();
      await ctx.db.insert("messages", {
        conversationId: `${a}_${b}_${s.listingId}`,
        senderId: s.guest.id,
        receiverId: s.host.id,
        listingId: s.listingId,
        content: "old",
        read: false,
        createdAt: NOW,
      });
      return id;
    });
    const page = { numItems: 20, cursor: null };
    expect((await s.host.client.query(api.messages.getMessages, { conversationId: convId, paginationOpts: page })).page).toHaveLength(1);
    await s.t.mutation(internal.messages.backfillConversationKeys, {});
    const conv = await s.t.run((ctx) => ctx.db.get(convId));
    expect(conv?.conversationKey).toBe(`${s.listingId}:${s.guest.id}`);
    await s.host.client.mutation(api.messages.send, { conversationId: convId as Id<"conversations">, content: "new" });
    const msgs = await s.host.client.query(api.messages.getMessages, { conversationId: convId, paginationOpts: page });
    expect(msgs.page.map((m) => m.content)).toEqual(["new", "old"]);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  });

  test("landlord can respond to an open housing request", async () => {
    const s = await setup();
    const requestId = await s.t.run((ctx) =>
      ctx.db.insert("housingRequests", {
        userId: s.guest.id,
        city: "Flagstaff",
        state: "AZ",
        moveInDate: NOW + 30 * DAY,
        duration: 3,
        maxBudget: 3500,
        bedrooms: 2,
        petFriendly: false,
        description: "Nurse",
        status: "open",
        createdAt: NOW,
      })
    );
    await expect(
      s.other.client.mutation(api.messages.startFromHousingRequest, { requestId, content: "hi" })
    ).rejects.toThrow(/Only hosts/);
    const { conversationId } = await s.host.client.mutation(api.messages.startFromHousingRequest, {
      requestId,
      content: "My cabin fits!",
    });
    const conv = await s.guest.client.query(api.messages.get, { conversationId });
    expect(conv?.myRole).toBe("guest");
    expect(conv?.lastMessage).toBe("My cabin fits!");
  });
});
