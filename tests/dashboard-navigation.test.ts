import { describe, expect, it } from "vitest";
import {
  dashboardGroups,
  dashboardFooter,
  dashboardItemActive,
  componentLibraryAllowed,
  COMPONENT_LIBRARY_HREF,
  NOTIFICATIONS_HREF,
  SETTINGS_HREF,
} from "../components/dashboard/navigation";
import { dashboardRouteAllowed } from "../lib/dashboard-access";

const hrefs = (role: "tenant" | "landlord" | "admin") =>
  dashboardGroups(role)
    .flatMap((g) => g.items)
    .map((i) => i.href);
describe("dashboard navigation contracts", () => {
  it("matches complete route segments and keeps overview distinct from descendant pages", () => {
    expect(
      dashboardItemActive(
        "/dashboard/landlord/listings/item/edit",
        "/dashboard/landlord/listings",
      ),
    ).toBe(true);
    expect(
      dashboardItemActive(
        "/dashboard/landlord/listings-new",
        "/dashboard/landlord/listings",
      ),
    ).toBe(false);
    expect(
      dashboardItemActive(
        "/dashboard/landlord/listings",
        "/dashboard/landlord",
      ),
    ).toBe(false);
    expect(
      dashboardItemActive("/dashboard/landlord", "/dashboard/landlord"),
    ).toBe(true);
    expect(
      dashboardItemActive(
        "/dashboard/tenant/saved",
        "/dashboard/tenant/searches",
      ),
    ).toBe(false);
  });
  it("preserves role destinations without exposing staff or owner management as traveler navigation", () => {
    const owner = dashboardGroups("landlord")
      .flatMap((g) => g.items)
      .map((i) => i.href);
    const traveler = dashboardGroups("tenant")
      .flatMap((g) => g.items)
      .map((i) => i.href);
    const staff = dashboardGroups("admin")
      .flatMap((g) => g.items)
      .map((i) => i.href);
    expect(owner).toEqual(
      expect.arrayContaining([
        "/dashboard/landlord/listings",
        "/dashboard/landlord/requests",
        "/dashboard/landlord/analytics",
        "/dashboard/landlord/billing",
      ]),
    );
    expect(owner.some((h) => h.startsWith("/dashboard/tenant"))).toBe(false);
    expect(traveler).toEqual(
      expect.arrayContaining([
        "/dashboard/tenant",
        "/dashboard/housing-requests",
        "/dashboard/inquiries",
        "/dashboard/tenant/saved",
        "/dashboard/tenant/searches",
      ]),
    );
    expect(
      traveler.some(
        (h) =>
          h.startsWith("/dashboard/landlord") ||
          h.startsWith("/dashboard/admin"),
      ),
    ).toBe(false);
    expect(staff).toEqual(
      expect.arrayContaining([
        "/dashboard/admin/listings",
        "/dashboard/admin/reviews",
        "/dashboard/admin/users",
        "/dashboard/admin/reports",
        "/dashboard/admin/support",
      ]),
    );
    for (const role of ["landlord", "tenant", "admin"] as const) {
      const paths = [
        ...dashboardGroups(role).flatMap((g) => g.items),
        ...dashboardFooter(role, true),
      ].map((i) => i.href);
      expect(new Set(paths).size).toBe(paths.length);
    }
  });

  it("adds the contracted entries per role (00-plan section 5)", () => {
    expect(hrefs("admin")).toEqual(
      expect.arrayContaining([
        "/dashboard/admin/bookings",
        "/dashboard/admin/waitlist",
        "/dashboard/admin/audit",
      ]),
    );
    expect(hrefs("landlord")).toContain("/dashboard/landlord/calendar");
    expect(hrefs("tenant").some((h) => h.includes("calendar"))).toBe(false);
    for (const role of ["landlord", "tenant", "admin"] as const) {
      expect(hrefs(role)).toContain(NOTIFICATIONS_HREF);
      expect(dashboardFooter(role, false).map((i) => i.href)).toContain(
        SETTINGS_HREF,
      );
      // Every role may open the pages its navigation links to.
      for (const href of hrefs(role))
        expect([role, href, dashboardRouteAllowed(role, href)]).toEqual([
          role,
          href,
          true,
        ]);
    }
    const labels = dashboardGroups("admin")
      .flatMap((g) => g.items)
      .map((i) => i.label);
    expect(labels).toEqual(
      expect.arrayContaining(["Bookings", "Waitlist", "Audit log"]),
    );
  });

  it("gives every item in a role's navigation a distinct label", () => {
    for (const role of ["tenant", "landlord", "admin"] as const) {
      const labels = dashboardGroups(role)
        .flatMap((g) => g.items)
        .map((i) => i.label);
      expect(new Set(labels).size).toBe(labels.length);
    }
    const admin = Object.fromEntries(
      dashboardGroups("admin")
        .flatMap((g) => g.items)
        .map((i) => [i.href, i.label]),
    );
    // Metrics and the support queue must not both read as "reports".
    expect(admin["/dashboard/admin/reports"]).toBe("Analytics");
    expect(admin["/dashboard/admin/support"]).toBe("Support & reports");
  });

  it("shows the component library only to staff, or to everyone in development", () => {
    const footer = (role: "tenant" | "landlord" | "admin", dev: boolean) =>
      dashboardFooter(role, dev).map((i) => i.href);
    expect(footer("tenant", false)).not.toContain(COMPONENT_LIBRARY_HREF);
    expect(footer("landlord", false)).not.toContain(COMPONENT_LIBRARY_HREF);
    expect(footer("admin", false)).toContain(COMPONENT_LIBRARY_HREF);
    for (const role of ["tenant", "landlord", "admin"] as const)
      expect(footer(role, true)).toContain(COMPONENT_LIBRARY_HREF);
    expect(componentLibraryAllowed("tenant", false)).toBe(false);
    expect(componentLibraryAllowed("landlord", false)).toBe(false);
    expect(componentLibraryAllowed("admin", false)).toBe(true);
    expect(componentLibraryAllowed("tenant", true)).toBe(true);
  });
});
