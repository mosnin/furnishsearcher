import { describe, it, expect } from "vitest";
import { DAY, isAvailable, searchDateRange, validateStay } from "../lib/stays";

describe("monthly stay dates", () => {
  it("resolves relative dates without stale hardcoded months", () => {
    expect(
      searchDateRange("next-month", new Date("2026-12-28T12:00:00Z")),
    ).toEqual({ moveIn: Date.UTC(2027, 0, 1), moveOut: Date.UTC(2027, 0, 31) });
    expect(searchDateRange("flexible")).toEqual({});
  });
  it("rejects invalid, reversed, non-midnight and short dates", () => {
    for (const [a, b] of [
      [NaN, DAY],
      [DAY, 0],
      [1, 31 * DAY],
      [0, 29 * DAY],
    ])
      expect(() => validateStay(a, b)).toThrow();
  });
  it("honors minimum stays and exclusive checkout boundaries", () => {
    expect(isAvailable({ availableFrom: 0, minStay: 2 }, [], 0, 30 * DAY)).toBe(
      false,
    );
    expect(
      isAvailable(
        { availableFrom: 0, minStay: 1 },
        [{ startDate: 30 * DAY, endDate: 60 * DAY }],
        0,
        30 * DAY,
      ),
    ).toBe(true);
  });
});

import {
  bookingEventActorTitle,
  bookingEventTitle,
  answerBy,
  formatCents,
  isPastAnswerBy,
  stayEstimate,
  stayPhase,
  statusLabel,
} from "../lib/stays";
import {
  emptyListingDetails,
  validateListingDetails,
  validateStayPolicy,
  withStayPolicy,
} from "../lib/listing-details";

describe("booking lifecycle helpers", () => {
  const moveIn = 100 * DAY,
    moveOut = 190 * DAY;
  it("derives the phase of a confirmed stay from UTC days, never storing it", () => {
    const stay = { status: "accepted", moveIn, moveOut };
    expect(stayPhase(stay, moveIn - 1)).toBe("upcoming");
    expect(stayPhase(stay, moveIn + 5)).toBe("in_stay");
    expect(stayPhase(stay, moveOut - 1)).toBe("in_stay");
    expect(stayPhase(stay, moveOut)).toBe("completed");
    expect(stayPhase({ ...stay, status: "pending" }, moveIn)).toBeNull();
  });
  it("estimates rent and fees for display only", () => {
    const estimate = stayEstimate({
      monthlyRateCents: 210_000,
      moveIn,
      moveOut,
      fees: [
        { name: "Cleaning", amount: 150, refundable: false, frequency: "once" },
        { name: "Deposit", amount: 1000, refundable: true, frequency: "once" },
        {
          name: "Utilities",
          amount: 80.5,
          refundable: false,
          frequency: "monthly",
        },
      ],
    })!;
    expect(estimate.months).toBe(3);
    expect(estimate.rentCents).toBe(630_000);
    expect(estimate.fees.map((f) => f.cents)).toEqual([
      15_000, 100_000, 24_150,
    ]);
    expect(estimate.totalCents).toBe(630_000 + 15_000 + 100_000 + 24_150);
    expect(estimate.refundableCents).toBe(100_000);
    // 91 nights at $2,650 a month prorate to $8,038.33, shown as $8,038.
    expect(
      stayEstimate({
        monthlyRateCents: 265_000,
        moveIn,
        moveOut: moveIn + 91 * DAY,
      })!.rentCents,
    ).toBe(803_800);
    expect(stayEstimate({ monthlyRateCents: 0, moveIn, moveOut })).toBeNull();
    expect(
      stayEstimate({ monthlyRateCents: 100, moveIn: moveOut, moveOut: moveIn }),
    ).toBeNull();
    expect(formatCents(210_000)).toBe("$2,100");
    expect(formatCents(210_050)).toBe("$2,100.50");
  });
  it("bounds the answer window by move-in day", () => {
    expect(answerBy(0, 10 * DAY, 2 * DAY)).toBe(2 * DAY);
    expect(answerBy(0, 0, 2 * DAY)).toBe(DAY);
    expect(isPastAnswerBy({ status: "pending", expiresAt: 5 }, 5)).toBe(true);
    expect(isPastAnswerBy({ status: "pending", expiresAt: 5 }, 4)).toBe(false);
    expect(isPastAnswerBy({ status: "accepted", expiresAt: 5 }, 9)).toBe(false);
    expect(isPastAnswerBy({ status: "pending" }, 9)).toBe(false);
    expect(statusLabel("expired", "offer")).toBe("Offer expired");
    expect(statusLabel("pending")).toBe("Awaiting owner");
    expect(statusLabel("pending", undefined, "owner")).toBe(
      "Needs your answer",
    );
    expect(statusLabel("offered", "offer", "owner")).toBe("Offer sent");
    expect(bookingEventTitle("offer_sent")).toBe(
      "You received a special offer",
    );
    expect(bookingEventActorTitle("offer_sent")).toBe(
      "You sent a special offer",
    );
    expect(bookingEventActorTitle("withdrawn", "offer")).toBe(
      "You withdrew the special offer",
    );
  });
  it("keeps the stored stay policy through a listing content save", () => {
    const stored = {
      ...emptyListingDetails(),
      checkInInstructions: "Lockbox 4417",
      cancellationPolicy: "strict" as const,
    };
    const edited = withStayPolicy(
      validateListingDetails({ ...stored, rules: "No parties" }),
      stored,
    );
    expect(edited).toMatchObject({
      rules: "No parties",
      checkInInstructions: "Lockbox 4417",
      cancellationPolicy: "strict",
    });
    expect(withStayPolicy(emptyListingDetails(), undefined)).toEqual(
      emptyListingDetails(),
    );
    expect(validateStayPolicy({ checkInInstructions: "  " })).toEqual({});
    expect(() =>
      validateStayPolicy({ cancellationPolicy: "lenient" as never }),
    ).toThrow("cancellation policy");
  });
});
