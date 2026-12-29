import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_DESCRIPTION, SITE_TITLE, siteUrl } from "../lib/seo/site";
import { siteOpenGraph, socialImage } from "../lib/seo/social";

describe("Getaway link sharing", () => {
  it("uses an absolute public image and the site copy for the home card", () => {
    const image = new URL(socialImage.url);
    expect(image.origin).toBe(new URL(siteUrl()).origin);
    expect(image.pathname).toBe("/brand/getaway-clouds.png");
    expect(siteOpenGraph.images).toEqual([socialImage]);
    expect(siteOpenGraph.title).toBe(SITE_TITLE);
    expect(siteOpenGraph.description).toBe(SITE_DESCRIPTION);
    expect(SITE_TITLE).toContain("Getaway");
    expect(SITE_DESCRIPTION.length).toBeGreaterThan(0);
    expect(socialImage.alt).toContain("Getaway");
  });

  it("publishes a PNG with the dimensions announced to crawlers", () => {
    const png = readFileSync("public" + new URL(socialImage.url).pathname);
    expect(socialImage.type).toBe("image/png");
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(png.readUInt32BE(16)).toBe(socialImage.width);
    expect(png.readUInt32BE(20)).toBe(socialImage.height);
    expect([socialImage.width, socialImage.height]).toEqual([1200, 630]);
  });
});
