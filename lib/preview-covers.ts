// Sample homes share a small set of stock photos. Show the least recently
// used one from each home's own gallery. Leave uploaded galleries untouched.
export function previewCovers<T extends { photos: string[] }>(listings: T[]) {
  const lastShown = new Map<string, number>();
  const position = (url: string) => lastShown.get(url) ?? -1;
  return listings.map((listing, index) => {
    const { photos } = listing;
    if (photos.length < 2 || !photos.every((url) => url.startsWith("https://images.pexels.com/photos/"))) {
      return listing;
    }
    const cover = photos.reduce((best, url) => position(url) < position(best) ? url : best);
    lastShown.set(cover, index);
    const start = photos.indexOf(cover);
    if (!start) return listing;
    return { ...listing, photos: [...photos.slice(start), ...photos.slice(0, start)] };
  });
}
