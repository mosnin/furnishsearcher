import { expect, it } from "vitest";
import { previewCovers } from "../lib/preview-covers";

it("spaces out repeated sample photos without changing the inventory or gallery contents", () => {
  const images = [1, 2, 3, 4, 5].map((n) => `https://images.pexels.com/photos/${n}/home.jpg`);
  const rows = Array.from({ length: 12 }, (_, id) => ({ id, photos: [...images] }));
  const original = structuredClone(rows);
  const display = previewCovers(rows);
  expect(rows).toEqual(original);
  display.forEach(({ id, photos }, i) => {
    expect(id).toBe(i);
    expect(photos[0]).toBe(images[i % images.length]);
    expect(new Set(photos)).toEqual(new Set(images));
  });
});

it("leaves owner galleries, single photos and empty cards alone", () => {
  const photos = ["https://example.test/cover.jpg", "https://example.test/second.jpg"];
  const rows = [{ photos }, { photos }, { photos: [] }, { photos: [photos[0]] }];
  previewCovers(rows).forEach((row, i) => expect(row).toBe(rows[i]));
});
