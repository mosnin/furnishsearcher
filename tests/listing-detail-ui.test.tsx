import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  CheckCircle,
  Desk,
  Door,
  ForkKnife,
  PawPrint,
  Toilet,
  WashingMachine,
  Wheelchair,
} from "../components/icons";
import { AMENITIES } from "../lib/search-options";
import {
  amenityIcon,
  amenityLabel,
} from "../components/public-experience/property-sections";

vi.mock("convex/react", () => ({
  useConvexAuth: () => ({ isLoading: false, isAuthenticated: false }),
  useQuery: () => ({ status: "sign-in" }),
  useMutation: () => vi.fn(),
}));
vi.mock("@/components/auth/use-account", () => ({
  useAuthState: () => ({ authUserId: null, isLoaded: true }),
}));
// There is no vitest alias config; map the "@/" imports these modules use.
vi.mock("@/components/icons", () => vi.importActual("../components/icons"));
vi.mock("@/components/ui-system/primitives", () => ({
  Modal: () => null,
  Button: () => null,
}));
vi.mock("@/convex/_generated/api", () => vi.importActual("../convex/_generated/api"));
vi.mock("@/lib/errors", () => vi.importActual("../lib/errors"));
vi.mock("@/lib/utils", () => vi.importActual("../lib/utils"));

describe("listing amenities", () => {
  it("picks the icon by whole keyword, the specific word first", () => {
    expect(amenityIcon("Dishwasher")).toBe(ForkKnife);
    expect(amenityIcon("Washer/Dryer")).toBe(WashingMachine);
    // "Dedicated" contains "cat"; it must not read as a pet amenity.
    expect(amenityIcon("Dedicated Workspace")).toBe(Desk);
    expect(amenityIcon("Pet Friendly")).toBe(PawPrint);
    expect(amenityIcon("Carpeted floors")).toBe(CheckCircle);
    expect(amenityIcon("Home theater")).toBe(CheckCircle);
    expect(amenityIcon("Accessible Bathroom")).toBe(Toilet);
    expect(amenityIcon("Wheelchair Accessible")).toBe(Wheelchair);
    expect(amenityIcon("Step-free Entry")).toBe(Door);
  });

  it("gives every catalogue amenity a specific icon", () => {
    for (const amenity of AMENITIES)
      expect(amenityIcon(amenity), amenity).not.toBe(CheckCircle);
  });

  it("shows catalogue labels in sentence case, keeping acronyms", () => {
    expect(amenityLabel("Pet Friendly")).toBe("Pet friendly");
    expect(amenityLabel("Utilities Included")).toBe("Utilities included");
    expect(amenityLabel("Washer/Dryer")).toBe("Washer/dryer");
    expect(amenityLabel("Step-free Entry")).toBe("Step-free entry");
    expect(amenityLabel("Air Conditioning")).toBe("Air conditioning");
    expect(amenityLabel("WiFi")).toBe("WiFi");
    expect(amenityLabel("TV")).toBe("TV");
    expect(amenityLabel("Smart TV")).toBe("Smart TV");
    expect(amenityLabel("A/C")).toBe("A/C");
    expect(amenityLabel("covered parking")).toBe("covered parking");
  });
});

describe("listing phone contact", () => {
  it("sends a signed-out visitor to sign in with the redirect the auth form reads", async () => {
    const { ListingPhoneContact } = await import(
      "../components/listing-phone-contact"
    );
    const html = renderToString(
      <ListingPhoneContact listingId={"k17abcdefghijklmnop1" as never} />,
    );
    expect(html).toContain(
      `href="/sign-in?redirect=${encodeURIComponent("/listings/k17abcdefghijklmnop1")}"`,
    );
    expect(html).not.toContain("redirect_url");
  });
});
