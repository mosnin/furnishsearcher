type Home = { price: number; bedrooms: number; petFriendly: boolean };

// Keep the newest homes together, then give every other property one spot.
// Inventory may change as owners publish, pause and edit their listings.
export function homeCollections<T extends Home>(listings: T[]) {
  const rows: { title: string; homes: T[] }[] = [];
  const add = (title: string, homes: T[]) => {
    if (homes.length) rows.push({ title, homes });
  };
  add("New listings", listings.slice(0, 6));
  let rest = listings.slice(6);
  const take = (matches: (home: T) => boolean) => {
    const selected = rest.filter(matches);
    rest = rest.filter(home => !matches(home));
    return selected;
  };
  add("Under $2,200 a month", take(home => home.price < 2200).sort((a, b) => a.price - b.price));
  add("Pet-friendly homes", take(home => home.petFriendly));
  add("Studios and one-bedrooms", take(home => home.bedrooms <= 1));
  add("Two-bedroom stays", take(home => home.bedrooms === 2));
  add("More furnished homes", rest);
  return rows;
}
