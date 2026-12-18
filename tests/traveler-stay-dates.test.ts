import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatStayDate } from "../lib/utils";

/**
 * Housing-request move-in dates are stored at UTC midnight (`Date.parse("YYYY-MM-DD")`
 * in app/housing-request). Formatting them in the viewer's zone shows the day
 * before for everyone west of UTC, so traveler screens must use formatStayDate.
 */
const screens = ["app/dashboard/tenant/page.tsx", "app/dashboard/profile/page.tsx"];

describe("traveler screens show stay dates in UTC", () => {
  it("formats a UTC-midnight move-in as that calendar day", () => {
    expect(formatStayDate(Date.parse("2027-01-15"))).toBe("Jan 15, 2027");
  });

  it.each(screens)("%s formats moveInDate with formatStayDate", (file) => {
    const source = readFileSync(join(__dirname, "..", file), "utf8");
    expect(source).toContain("formatStayDate(request.moveInDate)");
    expect(source).not.toMatch(/formatDate\([^)]*moveInDate/);
  });
});
