/**
 * Map placement for listing cards. Public coordinates are already coarsened by
 * the backend (~1 km). When a listing has no coordinates we fall back to its
 * city centroid (TOP_CITIES) with a small deterministic offset so pins in the
 * same city do not stack. Listings we cannot place are counted, never dropped
 * silently: the UI shows "N listings not shown on map".
 */
import { TOP_CITIES } from "@/lib/cities";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  price: number;
  title: string;
  city: string;
  state: string;
  photo?: string;
  bedrooms: number;
  bathrooms: number;
  /** True when placed at the city centroid rather than the listing's own coordinates. */
  approximate: boolean;
}

interface Placeable {
  _id: string;
  title: string;
  city: string;
  state: string;
  price: number;
  bedrooms: number;
  bathrooms: number;
  photos: string[];
  lat?: number;
  lng?: number;
}

const CITY_INDEX = new Map(TOP_CITIES.map((c) => [`${c.name.toLowerCase()}|${c.stateCode}`, c]));

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic offset of up to ~1.5 km, stable for a given listing id. */
function jitter(id: string) {
  const h = hash(id);
  const angle = ((h % 3600) / 3600) * Math.PI * 2;
  const r = 0.004 + ((h >>> 12) % 1000) / 1000 * 0.01;
  return { dLat: Math.sin(angle) * r, dLng: Math.cos(angle) * r * 1.3 };
}

export function placeListings(listings: readonly Placeable[]): { points: MapPoint[]; unplaced: number } {
  const points: MapPoint[] = [];
  let unplaced = 0;
  for (const l of listings) {
    const base = {
      id: l._id,
      price: l.price,
      title: l.title,
      city: l.city,
      state: l.state,
      photo: l.photos?.[0],
      bedrooms: l.bedrooms,
      bathrooms: l.bathrooms,
    };
    if (typeof l.lat === "number" && typeof l.lng === "number" && Number.isFinite(l.lat) && Number.isFinite(l.lng)) {
      points.push({ ...base, lat: l.lat, lng: l.lng, approximate: false });
      continue;
    }
    const city = CITY_INDEX.get(`${l.city.trim().toLowerCase()}|${l.state.trim().toUpperCase()}`);
    if (!city) {
      unplaced++;
      continue;
    }
    const { dLat, dLng } = jitter(l._id);
    points.push({ ...base, lat: city.lat + dLat, lng: city.lng + dLng, approximate: true });
  }
  return { points, unplaced };
}
