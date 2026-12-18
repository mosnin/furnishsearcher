import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import {
  DASHBOARD_ERROR_FALLBACK,
  dashboardErrorText,
} from "../components/dashboard/error-text";

describe("dashboard error boundary text", () => {
  it("shows a Convex user error's own sentence", () => {
    expect(dashboardErrorText(new ConvexError("This listing was removed."))).toBe(
      "This listing was removed.",
    );
    expect(
      dashboardErrorText(new ConvexError({ message: "Landlord access required." })),
    ).toBe("Landlord access required.");
  });

  it("never shows a render bug, a server error or a non-Error value", () => {
    for (const thrown of [
      new TypeError("Cannot read properties of undefined (reading 'title')"),
      new Error("[CONVEX Q(listings:get)] [Request ID: abc] Server Error"),
      new Error("Server Error"),
      "plain string",
      null,
      undefined,
      { message: "looks like an error" },
      new ConvexError(""),
    ])
      expect(dashboardErrorText(thrown)).toBe(DASHBOARD_ERROR_FALLBACK);
  });
});
