import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { MESSAGE_LIMITS, MESSAGE_LIMIT_TEXT } from "../convex/lib/messageLimits";
import { seedPublishedFixtures } from "./helpers/publication";

/**
 * Area C: per-account send limits, the in-app message notification, Ably
 * publish scheduling and grants, and booking events shown inline in a thread.
 */
const modules = import.meta.glob("../convex/**/*.ts");
const sendEmail = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendEmail };
  },
}));
const HOUR = 60 * 60 * 1000;
// Mid-window on a UTC day, so a run of sends never crosses a window boundary
// by accident.
const START = Date.UTC(2026, 11, 10, 9, 5);
const DAY = 86_400_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sendEmail.mockReset();
});

async function setup(listingCount = 2) {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const make = (name: string, role: "tenant" | "landlord") =>
      ctx.db.insert("users", {
        authUserId: name,
        role,
        name: name === "owner" ? "Maya Chen" : name === "tenant" ? "Jordan Lee" : name,
        email: `${name}@example.test`,
        createdAt: 0,
      });
    const owner = await make("owner", "landlord"),
      tenant = await make("tenant", "tenant"),
      other = await make("other", "tenant");
    const listings: Id<"listings">[] = [];
    for (let i = 0; i < listingCount; i++)
      listings.push(
        await ctx.db.insert("listings", {
          landlordId: owner,
          title: `Home ${i}`,
          description: "Fixture property",
          address: "Private address",
          city: "Austin",
          state: "TX",
          zip: "78701",
          bedrooms: 1,
          bathrooms: 1,
          price: 1900,
          propertyType: "Apartment",
          amenities: [],
          photos: [],
          petFriendly: false,
          utilitiesIncluded: true,
          parkingIncluded: true,
          availableFrom: 0,
          minStay: 1,
          status: "active" as const,
          createdAt: 0,
          views: 0,
        }),
      );
    return { owner, tenant, other, listings };
  });
  await seedPublishedFixtures(t);
  const tenant = t.withIdentity({ subject: "tenant" }),
    owner = t.withIdentity({ subject: "owner" }),
    other = t.withIdentity({ subject: "other" });
  const send = (
    content = "Is it available in January?",
    listing = ids.listings[0],
    clientRequestId?: string,
  ) =>
    tenant.mutation(api.messages.sendMessage, {
      senderId: ids.tenant,
      receiverId: ids.owner,
      listingId: listing,
      content,
      origin: "inbox",
      ...(clientRequestId ? { clientRequestId } : {}),
    });
  return { t, ids, tenant, owner, other, send };
}

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const scheduled = (t: Awaited<ReturnType<typeof setup>>["t"]) =>
  t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());

describe("message send limits", () => {
  it("allows 30 messages an hour, refuses the next, and opens again in the next hour", async () => {
    const { send } = await setup();
    for (let i = 0; i < MESSAGE_LIMITS.perHour; i++) await send(`Message ${i}`);
    await expect(send("One too many")).rejects.toThrow(MESSAGE_LIMIT_TEXT.hour);
    vi.setSystemTime(START + HOUR);
    await expect(send("Next hour")).resolves.toBeDefined();
  });

  it("does not count idempotent retries or refused sends against the quota", async () => {
    const { send, t, ids } = await setup();
    for (let i = 0; i < MESSAGE_LIMITS.perHour - 1; i++)
      await send(`Message ${i}`, ids.listings[0], uuid(i));
    // A retry of an already saved send returns the saved message.
    const again = await send("Message 0", ids.listings[0], uuid(0));
    await expect(send("   ")).rejects.toThrow("2,000 characters");
    await expect(send("Last allowed")).resolves.toBeDefined();
    await expect(send("Over")).rejects.toThrow(MESSAGE_LIMIT_TEXT.hour);
    const rows = await t.run((ctx) =>
      ctx.db
        .query("messages")
        .withIndex("by_sender_request", (q) =>
          q.eq("senderId", ids.tenant).eq("clientRequestId", uuid(0)),
        )
        .collect(),
    );
    expect(rows.map((r) => r._id)).toEqual([again]);
  });

  it("caps messages at 200 a day across hours", async () => {
    const { send } = await setup();
    for (let i = 0; i < MESSAGE_LIMITS.perDay; i++) {
      if (i > 0 && i % MESSAGE_LIMITS.perHour === 0)
        vi.setSystemTime(START + (i / MESSAGE_LIMITS.perHour) * HOUR);
      await send(`Message ${i}`);
    }
    vi.setSystemTime(START + 7 * HOUR);
    await expect(send("Over the day")).rejects.toThrow(MESSAGE_LIMIT_TEXT.day);
    vi.setSystemTime(START + DAY);
    await expect(send("Tomorrow")).resolves.toBeDefined();
  });

  it("caps new conversations at 20 a day but keeps replies in existing ones open", async () => {
    const count = MESSAGE_LIMITS.newConversationsPerDay + 1;
    const { send, ids } = await setup(count);
    for (let i = 0; i < count - 1; i++) await send("Hello", ids.listings[i]);
    await expect(send("Hello", ids.listings[count - 1])).rejects.toThrow(
      MESSAGE_LIMIT_TEXT.newConversations,
    );
    await expect(send("Follow-up", ids.listings[0])).resolves.toBeDefined();
  });

  it("keys limits per account, so another sender is unaffected", async () => {
    const { send, owner, ids } = await setup();
    for (let i = 0; i < MESSAGE_LIMITS.perHour; i++) await send(`Message ${i}`);
    await expect(
      owner.mutation(api.messages.sendMessage, {
        senderId: ids.owner,
        receiverId: ids.tenant,
        listingId: ids.listings[0],
        content: "Thanks, happy to help.",
        origin: "inbox",
      }),
    ).resolves.toBeDefined();
  });
});

describe("message notifications", () => {
  it("notifies the recipient once per conversation and refreshes the unread row", async () => {
    const { t, send, ids } = await setup();
    await send("First question");
    await send("Second question");
    const rows = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(rows).toHaveLength(1);
    const conv = await t.run((ctx) => ctx.db.query("conversations").first());
    expect(rows[0]).toMatchObject({
      userId: ids.owner,
      kind: "message",
      title: "New message from Jordan Lee",
      body: "Second question",
      href: `/dashboard/messages?conv=${conv!._id}`,
      groupKey: `message:${conv!._id}`,
      read: false,
    });
  });

  it("does not notify the sender and starts a new row once the old one is read", async () => {
    const { t, send, owner, ids } = await setup();
    await send("Question");
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("notifications").first())!;
      await ctx.db.patch(row._id, { read: true });
    });
    await owner.mutation(api.messages.sendMessage, {
      senderId: ids.owner,
      receiverId: ids.tenant,
      listingId: ids.listings[0],
      content: "Answer",
      origin: "inbox",
    });
    await send("Thanks");
    const rows = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(rows.map((r) => [r.userId, r.body, r.read])).toEqual([
      [ids.owner, "Question", true],
      [ids.tenant, "Answer", false],
      [ids.owner, "Thanks", false],
    ]);
  });

  it("clears the bell item when the recipient reads the thread", async () => {
    const { t, send, owner, ids } = await setup();
    await send("Question");
    const message = (await t.run((ctx) => ctx.db.query("messages").first()))!;
    await owner.mutation(api.messages.markRead, {
      conversationId: message.conversationId,
      userId: ids.owner,
    });
    const rows = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(rows.map((r) => [r.userId, r.read])).toEqual([[ids.owner, true]]);
  });
});

describe("Ably publish", () => {
  it("schedules nothing without ABLY_API_KEY", async () => {
    const { t, send } = await setup();
    await send();
    const names = (await scheduled(t)).map((s) => s.name);
    expect(names.some((n) => n.startsWith("realtime"))).toBe(false);
  });

  it("schedules a message ping and a read ping when the key is set", async () => {
    vi.stubEnv("ABLY_API_KEY", "app.key:secret");
    const { t, send, owner, ids } = await setup();
    const messageId = await send();
    const message = (await t.run((ctx) => ctx.db.get(messageId)))!;
    await owner.mutation(api.messages.markRead, {
      conversationId: message.conversationId,
      userId: ids.owner,
    });
    const pings = (await scheduled(t)).filter((s) => s.name.startsWith("realtime"));
    expect(pings.map((s) => s.args[0])).toEqual([
      {
        conversationId: message.conversationDocId,
        event: "message",
        data: { messageId, senderId: ids.tenant },
      },
      {
        conversationId: message.conversationDocId,
        event: "read",
        data: { readerId: ids.owner },
      },
    ]);
  });

  it("sends no read ping when the reader had nothing unread", async () => {
    vi.stubEnv("ABLY_API_KEY", "app.key:secret");
    const { t, send, owner, ids } = await setup();
    const messageId = await send();
    const message = (await t.run((ctx) => ctx.db.get(messageId)))!;
    const read = () =>
      owner.mutation(api.messages.markRead, {
        conversationId: message.conversationId,
        userId: ids.owner,
      });
    await read();
    // A focus change re-runs markRead on an already read thread.
    await read();
    await read();
    const reads = (await scheduled(t)).filter(
      (s) => s.name.startsWith("realtime") && s.args[0].event === "read",
    );
    expect(reads).toHaveLength(1);
  });

  it("publishes to the conversation channel with the key, and never throws", async () => {
    const { t, send } = await setup();
    const messageId = await send();
    const conversationId = (await t.run((ctx) => ctx.db.get(messageId)))!
      .conversationDocId!;
    const args = { conversationId, event: "message", data: { messageId } };
    expect(await t.action(internal.realtime.publish, args)).toEqual({
      published: false,
    });
    vi.stubEnv("ABLY_API_KEY", "app.key:secret");
    const fetchMock = vi.fn(async () => new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await t.action(internal.realtime.publish, args)).toEqual({
      published: true,
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      `https://rest.ably.io/channels/${encodeURIComponent(`conversation:${conversationId}`)}/messages`,
    );
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${btoa("app.key:secret")}`,
    );
    expect(JSON.parse(String(init.body))).toEqual({
      name: "message",
      data: { messageId },
    });
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    fetchMock.mockImplementationOnce(async () => new Response("no", { status: 401 }));
    expect(await t.action(internal.realtime.publish, args)).toEqual({
      published: false,
    });
    fetchMock.mockImplementationOnce(async () => {
      throw new Error("network down");
    });
    expect(await t.action(internal.realtime.publish, args)).toEqual({
      published: false,
    });
    errors.mockRestore();
  });
});

describe("realtime capability", () => {
  it("grants only a participant, for that one channel, and names the other side", async () => {
    const { t, send, tenant, owner, other, ids } = await setup();
    const messageId = await send();
    const conversationId = (await t.run((ctx) => ctx.db.get(messageId)))!
      .conversationDocId!;
    expect(await tenant.query(api.realtime.capability, { conversationId })).toEqual({
      clientId: ids.tenant,
      channel: `conversation:${conversationId}`,
      otherUserId: ids.owner,
    });
    expect(
      (await owner.query(api.realtime.capability, { conversationId }))?.otherUserId,
    ).toBe(ids.tenant);
    expect(await other.query(api.realtime.capability, { conversationId })).toBeNull();
    expect(await t.query(api.realtime.capability, { conversationId })).toBeNull();
    expect(
      await tenant.query(api.realtime.capability, { conversationId: "not-an-id" }),
    ).toBeNull();
    expect(await tenant.query(api.realtime.capability, {})).toBeNull();
  });

  it("grants nothing once either side has blocked the other", async () => {
    const { t, send, tenant, owner } = await setup();
    const messageId = await send();
    const conversationId = (await t.run((ctx) => ctx.db.get(messageId)))!
      .conversationDocId!;
    await owner.mutation(api.messages.setBlocked, {
      conversationId,
      blocked: true,
    });
    expect(await tenant.query(api.realtime.capability, { conversationId })).toBeNull();
    expect(await owner.query(api.realtime.capability, { conversationId })).toBeNull();
  });
});

describe("booking events in the thread", () => {
  it("returns the stay's events for both participants, oldest first, and nothing else", async () => {
    const { t, tenant, owner, other, ids } = await setup();
    const request = {
      listingId: ids.listings[0],
      moveIn: Date.UTC(2027, 0, 10),
      moveOut: Date.UTC(2027, 3, 11),
      occupants: 1,
      pets: false,
      message: "Travel nurse, 13-week contract.",
    };
    const inquiryId = await tenant.mutation(api.inquiries.create, request);
    vi.setSystemTime(START + HOUR);
    await owner.mutation(api.inquiries.respond, {
      id: inquiryId,
      decision: "accepted",
    });
    // A stay on another property between the same people stays out of this thread.
    await tenant.mutation(api.inquiries.create, {
      ...request,
      listingId: ids.listings[1],
    });
    const conversationId = (await t.run((ctx) => ctx.db.get(inquiryId)))!
      .conversationId!;
    const forTenant = await tenant.query(api.messages.threadEvents, {
      conversationId,
    });
    expect(forTenant.map((e) => [e.action, e.mine, e.inquiryId])).toEqual([
      ["inquiry_created", true, inquiryId],
      ["confirmed", false, inquiryId],
    ]);
    expect(forTenant[1]).toMatchObject({
      afterMoveIn: request.moveIn,
      afterMoveOut: request.moveOut,
      createdAt: START + HOUR,
    });
    const forOwner = await owner.query(api.messages.threadEvents, {
      conversationId,
    });
    expect(forOwner.map((e) => e.mine)).toEqual([false, true]);
    await expect(
      other.query(api.messages.threadEvents, { conversationId }),
    ).rejects.toThrow("Conversation not found.");
    // Events are read, never written into the message history.
    const contents = await t.run(async (ctx) =>
      (await ctx.db.query("messages").collect()).map((m) => m.content),
    );
    expect(contents).toEqual([request.message, request.message]);
  });
});
