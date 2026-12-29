/** Neighborhoods, islands and regions can narrow a city or span several towns.
 * All other cities work directly from the listing's address. */
type Area = {
  id: string;
  label: string;
  aliases: string[];
  region: string;
  parent?: string;
  towns?: string[];
};

export const DESTINATION_AREAS: Area[] = [
  { id: "bali", label: "Bali", aliases: [], region: "Indonesia",
    towns: ["Ubud", "Canggu", "Denpasar", "Kuta", "Seminyak", "Uluwatu", "Sanur"] },
  { id: "mount-hood", label: "Mount Hood", aliases: ["mt hood", "mt. hood"], region: "OR",
    towns: ["Brightwood", "Rhododendron", "Welches", "Government Camp"] },
  { id: "florida-keys", label: "Florida Keys", aliases: ["the keys", "fl keys"], region: "FL",
    towns: ["Key Largo", "Islamorada", "Marathon", "Key West", "Big Pine Key", "Tavernier"] },
  { id: "brickell", label: "Brickell", aliases: ["brickell key"], region: "FL", parent: "Miami" },
  { id: "nakameguro", label: "Nakameguro", aliases: ["naka meguro"], region: "Japan", parent: "Tokyo" },
  { id: "notting-hill", label: "Notting Hill", aliases: [], region: "United Kingdom", parent: "London" },
  { id: "le-marais", label: "Le Marais", aliases: ["marais"], region: "France", parent: "Paris" },
  { id: "ipanema", label: "Ipanema", aliases: [], region: "Brazil", parent: "Rio de Janeiro" },
  { id: "bondi", label: "Bondi", aliases: ["bondi beach"], region: "Australia", parent: "Sydney" },
  { id: "sea-point", label: "Sea Point", aliases: [], region: "South Africa", parent: "Cape Town" },
  { id: "el-born", label: "El Born", aliases: [], region: "Spain", parent: "Barcelona" },
  { id: "roma-norte", label: "Roma Norte", aliases: [], region: "Mexico", parent: "Mexico City" },
  { id: "principe-real", label: "Príncipe Real", aliases: ["principe real"], region: "Portugal", parent: "Lisbon" },
  { id: "dubai-marina", label: "Dubai Marina", aliases: [], region: "United Arab Emirates", parent: "Dubai" },
];

export function selectedArea(filters: { tags?: readonly string[] }) {
  return DESTINATION_AREAS.find(area => filters.tags?.includes(area.id));
}

export function areaTitle(area: Area) {
  if (area.parent && !area.label.startsWith(area.parent)) return [area.label, area.parent].join(", ");
  return area.label;
}
